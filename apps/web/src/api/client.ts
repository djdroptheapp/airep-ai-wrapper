import type {
  BrainstormResult,
  ModelSettingsResponse,
  SessionResponse,
  UsageState,
  Entitlement,
  ChatMessage,
  ChatUsageEvent
} from "./types.ts";

const BASE = (import.meta.env.VITE_API_BASE_URL as string) ?? "";

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json"
  };
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({ code: "unknown", message: res.statusText }));
    throw Object.assign(new Error(body.message ?? res.statusText), { code: body.code });
  }
  return res.json() as Promise<T>;
}

export async function bootstrapSession(installId: string): Promise<SessionResponse> {
  const res = await fetch(`${BASE}/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ install_id: installId, platform: "web", app_version: "0.1.0" })
  });
  return handleResponse<SessionResponse>(res);
}

export async function fetchUsage(token: string): Promise<UsageState> {
  const res = await fetch(`${BASE}/usage/me`, { headers: authHeaders(token) });
  return handleResponse<UsageState>(res);
}

export async function fetchModelSettings(token: string): Promise<ModelSettingsResponse> {
  const res = await fetch(`${BASE}/settings/models`, { headers: authHeaders(token) });
  return handleResponse<ModelSettingsResponse>(res);
}

export async function updateModelPref(
  token: string,
  modelId: string,
  enabled: boolean
): Promise<void> {
  const res = await fetch(`${BASE}/settings/models/${encodeURIComponent(modelId)}`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify({ enabled })
  });
  await handleResponse<{ ok: boolean }>(res);
}

export async function updateLanguagePref(token: string, lang: string): Promise<void> {
  const res = await fetch(`${BASE}/settings/language`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify({ lang })
  });
  await handleResponse<{ ok: boolean }>(res);
}

export async function fetchEntitlement(token: string): Promise<Entitlement> {
  const res = await fetch(`${BASE}/entitlements/me`, { headers: authHeaders(token) });
  return handleResponse<Entitlement>(res);
}

export interface StreamChatCallbacks {
  onChunk: (chunk: string) => void;
  onUsage: (evt: ChatUsageEvent) => void;
  onDone: (evt: { request_id: string; conversation_id: string }) => void;
  onError: (err: Error & { code?: string }) => void;
  onAgentProgress?: (p: { agent: string; status: string; summary?: string }) => void;
  onBrainstormResult?: (result: BrainstormResult) => void;
}

export async function streamChat(
  token: string,
  input: {
    conversation_id: string;
    model_id: string;
    mode: "chat" | "brainstorm";
    messages: ChatMessage[];
  },
  callbacks: StreamChatCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const idempotencyKey = crypto.randomUUID();

  let res: Response;
  try {
    res = await fetch(`${BASE}/chat`, {
      method: "POST",
      headers: { ...authHeaders(token), "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({
        conversation_id: input.conversation_id,
        model_id: input.model_id,
        mode: input.mode,
        messages: input.messages
      }),
      signal
    });
  } catch (err) {
    if ((err as Error).name !== "AbortError") callbacks.onError(err as Error);
    return;
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ message: `HTTP ${res.status}`, code: "unknown" }));
    callbacks.onError(Object.assign(new Error(body.message), { code: body.code }));
    return;
  }

  if (!res.body) {
    callbacks.onError(new Error("No response body"));
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() ?? "";

      for (const block of blocks) {
        const lines = block.split("\n");
        let event = "message";
        let data = "";
        for (const line of lines) {
          if (line.startsWith("event: ")) event = line.slice(7).trim();
          else if (line.startsWith("data: ")) data = line.slice(6).trim();
        }
        if (!data) continue;
        try {
          const parsed = JSON.parse(data) as unknown;
          if (event === "delta") {
            callbacks.onChunk((parsed as { content: string }).content ?? "");
          } else if (event === "usage") {
            callbacks.onUsage(parsed as ChatUsageEvent);
          } else if (event === "done") {
            callbacks.onDone(parsed as { request_id: string; conversation_id: string });
          } else if (event === "agent_progress") {
            callbacks.onAgentProgress?.(parsed as { agent: string; status: string; summary?: string });
          } else if (event === "brainstorm_result") {
            callbacks.onBrainstormResult?.(parsed as BrainstormResult);
          } else if (event === "error") {
            const e = parsed as { code: string; message: string };
            callbacks.onError(Object.assign(new Error(e.message), { code: e.code }));
          }
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
