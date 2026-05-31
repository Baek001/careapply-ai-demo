import { GoogleGenAI } from "@google/genai";
import { Hono } from "hono";
import type { Context } from "hono";
import type { D1Database } from "@cloudflare/workers-types";
import { handle } from "hono/cloudflare-pages";
import { z } from "zod";
import {
  calculateMatches,
  type MatchResult,
  type UserProfile,
} from "../../client/src/lib/welfareData";
import type {
  AgentRecord,
  ChatResponse,
  ProfileResponse,
} from "../../shared/api";

type Bindings = {
  DB: D1Database;
  GEMINI_API_KEY?: string;
  PUBLIC_SERVICE_NAME?: string;
};

type AgentRow = {
  user_id: string;
  profile_json: string | null;
  recommendation_json: string | null;
  summary: string | null;
  updated_at: string | null;
};

const userIdSchema = z
  .string()
  .trim()
  .min(2, "아이디는 2자 이상이어야 합니다.")
  .max(32, "아이디는 32자 이하로 입력해 주세요.")
  .regex(/^[A-Za-z0-9_-]+$/, "아이디는 영문, 숫자, -, _만 사용할 수 있습니다.");

const profileSchema = z.object({
  age: z.number().int().min(0).max(120),
  region: z.string().min(1).max(40),
  householdType: z.string().min(1).max(40),
  incomeLevel: z.string().min(1).max(40),
  hasDisability: z.boolean(),
  hasIllness: z.boolean(),
  hasCaregiving: z.boolean(),
  issues: z.array(z.string().max(40)).max(12),
}) satisfies z.ZodType<UserProfile>;

const loginSchema = z.object({ userId: userIdSchema });
const profileRequestSchema = z.object({ profile: profileSchema });
const chatRequestSchema = z.object({
  message: z.string().trim().min(1).max(1000),
});

const app = new Hono<{ Bindings: Bindings }>().basePath("/api");

app.get("/health", c => {
  return c.json({
    ok: true,
    service: c.env.PUBLIC_SERVICE_NAME || "CareApply AI",
    dbConfigured: Boolean(c.env.DB),
    geminiConfigured: Boolean(c.env.GEMINI_API_KEY),
  });
});

app.post("/login", async c => {
  const body = await readJson(c.req.raw);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success)
    return validationError(c, parsed.error.issues[0]?.message);

  const userId = parsed.data.userId;
  await ensureUser(c.env.DB, userId);
  const agent = await readAgent(c.env.DB, userId);
  return c.json({ ok: true, userId, agent });
});

app.get("/agent/:userId", async c => {
  const parsed = userIdSchema.safeParse(c.req.param("userId"));
  if (!parsed.success)
    return validationError(c, parsed.error.issues[0]?.message);

  await ensureUser(c.env.DB, parsed.data);
  const agent = await readAgent(c.env.DB, parsed.data);
  return c.json({ ok: true, agent });
});

app.post("/agent/:userId/profile", async c => {
  const parsedUser = userIdSchema.safeParse(c.req.param("userId"));
  if (!parsedUser.success)
    return validationError(c, parsedUser.error.issues[0]?.message);

  const body = await readJson(c.req.raw);
  const parsed = profileRequestSchema.safeParse(body);
  if (!parsed.success)
    return validationError(c, parsed.error.issues[0]?.message);

  const userId = parsedUser.data;
  const profile = normalizeProfile(parsed.data.profile);
  const result = calculateMatches(profile);
  const summary = buildSummary(profile, result);

  await ensureUser(c.env.DB, userId);
  await upsertAgent(c.env.DB, userId, profile, result, summary);
  const agent = await readAgent(c.env.DB, userId);

  return c.json({ ok: true, agent, result } satisfies ProfileResponse);
});

app.post("/agent/:userId/chat", async c => {
  const parsedUser = userIdSchema.safeParse(c.req.param("userId"));
  if (!parsedUser.success)
    return validationError(c, parsedUser.error.issues[0]?.message);

  const body = await readJson(c.req.raw);
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success)
    return validationError(c, parsed.error.issues[0]?.message);

  const userId = parsedUser.data;
  await ensureUser(c.env.DB, userId);
  const agentBefore = await readAgent(c.env.DB, userId);
  const safeMessage = sanitizeChatMessage(parsed.data.message);
  const reply = await generateAgentReply({
    apiKey: c.env.GEMINI_API_KEY,
    agent: agentBefore,
    message: safeMessage,
  });
  const nextSummary = mergeSummary(agentBefore);

  await upsertAgent(
    c.env.DB,
    userId,
    agentBefore.profile,
    agentBefore.recommendation,
    nextSummary
  );
  const agent = await readAgent(c.env.DB, userId);

  return c.json({
    ok: true,
    reply: reply.text,
    summary: nextSummary,
    geminiConfigured: reply.geminiConfigured,
    agent,
  } satisfies ChatResponse);
});

app.notFound(c => c.json({ ok: false, error: "API endpoint not found" }, 404));

export const onRequest = handle(app);

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function validationError(c: Context, message?: string) {
  return c.json({ ok: false, error: message || "Invalid request" }, 400);
}

async function ensureUser(db: D1Database, userId: string) {
  await db
    .prepare(
      `INSERT INTO users (user_id, created_at, last_seen_at)
       VALUES (?, datetime('now'), datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET last_seen_at = datetime('now')`
    )
    .bind(userId)
    .run();
}

async function readAgent(db: D1Database, userId: string): Promise<AgentRecord> {
  const row = await db
    .prepare(
      `SELECT user_id, profile_json, recommendation_json, summary, updated_at
       FROM agents WHERE user_id = ?`
    )
    .bind(userId)
    .first<AgentRow>();

  if (!row) {
    return {
      userId,
      profile: null,
      recommendation: null,
      summary: null,
      updatedAt: null,
    };
  }

  return {
    userId: row.user_id,
    profile: safeJson<UserProfile>(row.profile_json),
    recommendation: safeJson<MatchResult>(row.recommendation_json),
    summary: row.summary,
    updatedAt: row.updated_at,
  };
}

async function upsertAgent(
  db: D1Database,
  userId: string,
  profile: UserProfile | null,
  recommendation: MatchResult | null,
  summary: string | null
) {
  await db
    .prepare(
      `INSERT INTO agents (user_id, profile_json, recommendation_json, summary, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         profile_json = excluded.profile_json,
         recommendation_json = excluded.recommendation_json,
         summary = excluded.summary,
         updated_at = datetime('now')`
    )
    .bind(
      userId,
      profile ? JSON.stringify(profile) : null,
      recommendation ? JSON.stringify(recommendation) : null,
      summary
    )
    .run();
}

function safeJson<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function normalizeProfile(profile: UserProfile): UserProfile {
  return {
    age: profile.age,
    region: profile.region,
    householdType: profile.householdType,
    incomeLevel: profile.incomeLevel,
    hasDisability: profile.hasDisability,
    hasIllness: profile.hasIllness,
    hasCaregiving: profile.hasCaregiving,
    issues: profile.issues.filter(issue => issue !== "none"),
  };
}

function buildSummary(profile: UserProfile, result: MatchResult) {
  const topServices = result.services
    .slice(0, 3)
    .map(service => service.name)
    .join(", ");
  const issueLabel =
    profile.issues.length > 0 ? profile.issues.join(", ") : "특이 어려움 없음";
  return [
    `${profile.region} 거주 ${profile.age}세 사용자의 복지 신청 준비 요약입니다.`,
    `가구/소득 선택값: ${profile.householdType}, ${profile.incomeLevel}.`,
    `어려움 선택값: ${issueLabel}.`,
    topServices
      ? `우선 확인할 서비스: ${topServices}.`
      : "현재 입력값으로는 30점 이상 추천 서비스가 부족합니다.",
    "최종 자격은 복지로, 주민센터 또는 보건복지상담센터 129에서 확인해야 합니다.",
  ].join(" ");
}

async function generateAgentReply({
  apiKey,
  agent,
  message,
}: {
  apiKey?: string;
  agent: AgentRecord;
  message: string;
}): Promise<{ text: string; geminiConfigured: boolean }> {
  if (!apiKey) {
    return {
      geminiConfigured: false,
      text: fallbackReply(agent),
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: buildGeminiPrompt(agent, message),
    });

    const text = response.text?.trim();
    return {
      geminiConfigured: true,
      text: text || fallbackReply(agent),
    };
  } catch {
    console.warn("Gemini generation failed; using fallback response.");
    return {
      geminiConfigured: false,
      text: fallbackReply(agent),
    };
  }
}

function buildGeminiPrompt(agent: AgentRecord, message: string) {
  const services =
    agent.recommendation?.services
      .slice(0, 5)
      .map(
        service =>
          `- ${service.name}: ${service.score}점, ${service.agency}, ${service.applicationMethod}`
      )
      .join("\n") || "아직 추천 결과가 없습니다.";

  const checklist =
    agent.recommendation?.checklist
      .slice(0, 8)
      .map(item => `- ${item.doc}${item.tip ? ` (${item.tip})` : ""}`)
      .join("\n") || "아직 체크리스트가 없습니다.";

  return `당신은 국민행복 신청도우미 AI의 복지 신청 준비 에이전트입니다.
역할: 공공데이터와 규칙 기반 추천 결과를 쉽게 설명하고, 필요 서류/신청 순서/주민센터 문의 문장을 도와줍니다.
금지: 최종 자격 판정, 신청 가능/불가능 확정, 법률·의료 확정 조언, 민감정보 저장 요구.
항상 안내: 실제 자격은 복지로, 주민센터, 보건복지상담센터 129에서 확인해야 합니다.

저장된 상담 요약:
${agent.summary || "아직 상담 요약이 없습니다."}

추천 서비스:
${services}

서류 체크리스트:
${checklist}

사용자 질문(전화번호·주민등록번호·이메일 등 민감 패턴은 제거된 상태):
${message}

한국어로 5문장 이내로 답하고, 가능하면 다음 행동 1~3개를 번호로 안내하세요.`;
}

function fallbackReply(agent: AgentRecord) {
  const firstService = agent.recommendation?.services[0];
  if (!firstService) {
    return "질문에 답하려면 먼저 기본 정보를 입력해 복지서비스 추천을 생성해 주세요. 저는 최종 자격 판정이 아니라 신청 준비를 돕는 에이전트이며, 실제 자격은 복지로·주민센터·129에서 확인해야 합니다.";
  }

  return `${firstService.name}을(를) 우선 확인해 보세요. 현재 점수는 ${firstService.score}점이며, 신청 기관은 ${firstService.agency}입니다. 필요한 서류는 ${firstService.requiredDocs.slice(0, 4).join(", ")} 등입니다. 실제 신청 자격은 복지로, 주민센터 또는 보건복지상담센터 129에서 최종 확인해야 합니다.`;
}

function mergeSummary(agent: AgentRecord) {
  const base = agent.summary || "개인 복지 에이전트가 생성되었습니다.";
  const serviceNames = agent.recommendation?.services
    ?.slice(0, 3)
    .map(service => service.name)
    .join(", ");
  const compactEvent = serviceNames
    ? `최근 에이전트 상담: ${serviceNames} 중심의 신청 순서, 서류, 문의 문장을 안내했습니다.`
    : "최근 에이전트 상담: 기본 정보 입력 후 맞춤 추천을 먼저 생성하도록 안내했습니다.";

  if (base.includes(compactEvent)) return base.slice(0, 1200);
  return `${base}\n${compactEvent}`.slice(0, 1200);
}

function sanitizeChatMessage(message: string) {
  return message
    .replace(/\b\d{6}-?[1-4]\d{6}\b/g, "[주민등록번호 제거]")
    .replace(/\b01[016789]-?\d{3,4}-?\d{4}\b/g, "[전화번호 제거]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[이메일 제거]")
    .replace(/\b\d{2,4}-\d{2,6}-\d{2,6}(?:-\d{1,4})?\b/g, "[번호 제거]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 700);
}
