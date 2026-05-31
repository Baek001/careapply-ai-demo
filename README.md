# 국민행복 신청도우미 AI (CareApply AI)

공공데이터 기반 복지서비스 매칭과 Gemini 기반 신청 준비 상담을 결합한 Cloudflare MVP입니다. 기존 프론트의 랜딩 → 5단계 입력 → 분석 → 결과 대시보드 흐름을 유지하면서, 아이디만으로 개인 복지 에이전트를 저장하고 다시 불러올 수 있게 구성했습니다.

## Live Service

- Live: https://careapply-ai-demo.pages.dev
- Health: https://careapply-ai-demo.pages.dev/api/health
- GitHub Repository: https://github.com/Baek001/careapply-ai-demo

## Tech Stack

- Frontend: React 19, Vite, Tailwind CSS, shadcn/Radix UI
- Backend: Cloudflare Pages Functions, Hono
- Database: Cloudflare D1
- AI: Google Gemini via `@google/genai`
- Tooling: TypeScript, Wrangler, Vitest

## Project Structure

```txt
client/src/                 React frontend
  pages/Home.tsx            Main preserved product flow
  components/IdLogin.tsx    ID-only personal agent login
  components/PersonalAgent.tsx
  lib/api.ts                Frontend API client
  lib/welfareData.ts        Public-data demo dataset + rule matching
functions/api/[[route]].ts  Hono Pages Functions API
shared/api.ts               Shared API response types
schema.sql                  D1 schema
wrangler.toml               Cloudflare Pages/D1 config
```

## Quickstart

```bash
pnpm install
pnpm check
pnpm build
pnpm db:migrate:local
WRANGLER_SEND_METRICS=false pnpm dev:cloudflare
```

Open `http://localhost:8788` and use an ID such as `contestA` to create a personal agent.

## Environment / Secrets

| Name                  | Where                                 | Required           | Purpose                       |
| --------------------- | ------------------------------------- | ------------------ | ----------------------------- |
| `GEMINI_API_KEY`      | Cloudflare secret / local `.dev.vars` | Production AI chat | Server-side Gemini generation |
| `PUBLIC_SERVICE_NAME` | `wrangler.toml` vars                  | No                 | Health response display name  |
| `DB`                  | Cloudflare D1 binding                 | Yes                | User/agent persistence        |

For local development, copy `.dev.vars.example` to `.dev.vars` and put the Gemini key there. Do not commit `.dev.vars` or any real secrets.

## Scripts

```bash
pnpm dev                 # Vite-only frontend dev, API fallback may be used
pnpm check               # TypeScript check
pnpm build               # Production frontend + compatibility server bundle
pnpm dev:cloudflare      # Cloudflare Pages Functions + D1 local server on :8788
pnpm db:migrate:local    # Apply D1 schema locally
pnpm db:migrate:remote   # Apply D1 schema to remote Cloudflare D1
pnpm smoke:api           # Health/login/profile/chat/multi-ID D1 smoke test
pnpm deploy              # Build and deploy Pages assets (requires Cloudflare setup)
```

## Verification

```bash
pnpm check
pnpm build
pnpm db:migrate:local
WRANGLER_SEND_METRICS=false pnpm dev:cloudflare
pnpm smoke:api
```

`pnpm smoke:api` verifies the D1 binding, ID-only login, saved profile/recommendation, Gemini fallback chat when no local secret is present, multi-ID isolation, and that raw chat text is not persisted in the saved summary.

## Data Use for Contest

This MVP uses source-attributed seed data normalized from official public-data categories rather than live public API calls. The sources are Bokjiro welfare service information, Public Data Portal welfare/social-security datasets, Social Service e-Voucher/provider information, KOSIS demographic statistics, and public MOHW/NHIS criteria. See `SERVICE_OVERVIEW.md` for the Korean contest-facing explanation.

## Cloudflare Deployment Notes

Deployed production URL: https://careapply-ai-demo.pages.dev

Already configured for this MVP:

1. D1 database `careapply-ai-db` is bound as `DB`.
2. `GEMINI_API_KEY` is configured as a Cloudflare Pages production secret.
3. Remote D1 schema migration has been applied.
4. Pages project `careapply-ai-demo` is deployed from `dist/public`.

## Safety Boundaries

- The app is an application-preparation assistant, not an official eligibility decision system.
- It stores only ID, non-sensitive profile selections, recommendation JSON, and summary.
- It does not persist raw chat, resident registration numbers, detailed income documents, diagnosis names, or actual application submissions.
- Final eligibility must be checked with Bokjiro, 주민센터, or 보건복지상담센터 129.
