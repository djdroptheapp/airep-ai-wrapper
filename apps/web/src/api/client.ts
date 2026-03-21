import type {
  SessionResponse,
  BrainstormInput,
  BrainstormResultEvent,
  UsageState,
  Entitlement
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

export interface BrainstormCallbacks {
  onHeartbeat: () => void;
  onResult: (evt: BrainstormResultEvent) => void;
  onDone: (evt: { request_id: string }) => void;
  onError: (err: Error) => void;
}

export async function brainstorm(
  token: string,
  input: BrainstormInput,
  callbacks: BrainstormCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const idempotencyKey = crypto.randomUUID();

  let res: Response;
  try {
    res = await fetch(`${BASE}/brainstorm`, {
      method: "POST",
      headers: { ...authHeaders(token), "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(input),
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
          if (event === "heartbeat") callbacks.onHeartbeat();
          else if (event === "result") callbacks.onResult(parsed as BrainstormResultEvent);
          else if (event === "done") callbacks.onDone(parsed as { request_id: string });
          else if (event === "error") {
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
