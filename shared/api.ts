import type { MatchResult, UserProfile } from "../client/src/lib/welfareData";

export interface AgentRecord {
  userId: string;
  profile: UserProfile | null;
  recommendation: MatchResult | null;
  summary: string | null;
  updatedAt: string | null;
}

export interface LoginRequest {
  userId: string;
}

export interface LoginResponse {
  ok: true;
  userId: string;
  agent: AgentRecord;
}

export interface AgentResponse {
  ok: true;
  agent: AgentRecord;
}

export interface ProfileRequest {
  profile: UserProfile;
}

export interface ProfileResponse {
  ok: true;
  agent: AgentRecord;
  result: MatchResult;
}

export interface ChatRequest {
  message: string;
}

export interface ChatResponse {
  ok: true;
  reply: string;
  summary: string;
  geminiConfigured: boolean;
  agent: AgentRecord;
}

export interface ApiErrorResponse {
  ok: false;
  error: string;
}
