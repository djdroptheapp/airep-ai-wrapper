import type {
  SessionResponse,
  ChatMessage,
  UsageState,
  Entitlement,
  SSEDeltaEvent,
  SSEUsageEvent,
  SSEDoneEvent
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

export async function fetchEntitlement(token: string): Promise<Entitlement> {
  const res = await fetch(`${BASE}/entitlements/me`, { headers: authHeaders(token) });
  return handleResponse<Entitlement>(res);
}

export interface StreamCallbacks {
  onDelta: (evt: SSEDeltaEvent) => void;
  onUsage: (evt: SSEUsageEvent) => void;
  onDone: (evt: SSEDoneEvent) => void;
  onError: (err: Error) => void;
}

export async function streamChat(
  token: string,
  modelId: string,
  messages: ChatMessage[],
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const idempotencyKey = crypto.randomUUID();

  let res: Response;
  try {
    res = await fetch(`${BASE}/chat`, {
      method: "POST",
      headers: { ...authHeaders(token), "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ model_id: modelId, stream: true, messages }),
      signal
    });
  } catch (err) {
    if ((err as Error).name !== "AbortError") callbacks.onError(err as Error);
    return;
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ message: `HTTP ${res.status}` }));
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
          if (event === "delta") callbacks.onDelta(parsed as SSEDeltaEvent);
          else if (event === "usage") callbacks.onUsage(parsed as SSEUsageEvent);
          else if (event === "done") callbacks.onDone(parsed as SSEDoneEvent);
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
