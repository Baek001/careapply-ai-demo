import type {
  AgentResponse,
  ChatResponse,
  LoginResponse,
  ProfileResponse,
} from "@shared/api";
import type { UserProfile } from "./welfareData";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || data?.ok === false) {
    throw new Error(data?.error || `API request failed: ${response.status}`);
  }
  return data as T;
}

export function loginWithId(userId: string) {
  return requestJson<LoginResponse>("/api/login", {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export function getAgent(userId: string) {
  return requestJson<AgentResponse>(`/api/agent/${encodeURIComponent(userId)}`);
}

export function saveProfile(userId: string, profile: UserProfile) {
  return requestJson<ProfileResponse>(`/api/agent/${encodeURIComponent(userId)}/profile`, {
    method: "POST",
    body: JSON.stringify({ profile }),
  });
}

export function sendAgentMessage(userId: string, message: string) {
  return requestJson<ChatResponse>(`/api/agent/${encodeURIComponent(userId)}/chat`, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}
