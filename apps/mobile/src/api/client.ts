export interface SessionResponse {
  access_token: string;
  usage_state: {
    usage_percent: number;
    cap_state: "normal" | "soft_warning" | "downgraded" | "hard_stop";
  };
}

export interface ModelResponse {
  default_model: string;
  models: Array<{
    id: string;
    label: string;
    tier: "default" | "premium";
  }>;
}

export interface UsageResponse {
  usage_percent: number;
  cap_state: "normal" | "soft_warning" | "downgraded" | "hard_stop";
  estimated_cost_usd: number;
}

export async function sendChat(
  baseUrl: string,
  accessToken: string,
  modelId: string,
  prompt: string
) {
  const response = await fetch(`${baseUrl}/chat`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `mobile-${Date.now()}`
    },
    body: JSON.stringify({
      model_id: modelId,
      stream: true,
      messages: [{ role: "user", content: prompt }]
    })
  });

  return response.text();
}

export async function createSession(baseUrl: string, installId: string) {
  const response = await fetch(`${baseUrl}/sessions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      install_id: installId,
      platform: "android",
      app_version: "0.1.0"
    })
  });
  return (await response.json()) as SessionResponse;
}

export async function fetchModels(baseUrl: string, accessToken: string) {
  const response = await fetch(`${baseUrl}/models`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });
  return (await response.json()) as ModelResponse;
}

export async function fetchUsage(baseUrl: string, accessToken: string) {
  const response = await fetch(`${baseUrl}/usage/me`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });
  return (await response.json()) as UsageResponse;
}
