import type { AppDeps, ProviderTopupAttempt, ProviderTopupJob } from "../types.js";

export interface TopupExecutionResult {
  success: boolean;
  response_json: string;
  error_message: string | null;
}

export interface PaymentExecutor {
  name: string;
  execute(job: ProviderTopupJob): Promise<TopupExecutionResult>;
}

// ── Stub executor (used when credentials are not configured) ──────────────────

export class StubPaymentExecutor implements PaymentExecutor {
  readonly name = "stub";

  async execute(job: ProviderTopupJob): Promise<TopupExecutionResult> {
    console.log(`[topup-executor:stub] simulating top-up of $${job.amount_usd} for provider ${job.provider}`);
    const response = {
      stub: true,
      job_id: job.id,
      amount_usd: job.amount_usd,
      note: "Real NanoGPT top-up credentials not configured — set NANOGPT_API_KEY and NANOGPT_BASE_URL"
    };
    return {
      success: true,
      response_json: JSON.stringify(response),
      error_message: null
    };
  }
}

// ── NanoGPT top-up executor ───────────────────────────────────────────────────
//
// Uses the NanoGPT API to add credit to the shared provider pool.
//
// API call: POST ${baseUrl}/topup
// Headers:  Authorization: Bearer <apiKey>
//           Content-Type: application/json
// Body:     { "amount": <amount_usd> }
//
// Response fields extracted (whichever the API provides):
//   tx_hash, transaction_id, txid, reference_id, amount, status
//
// Dedicated env vars take precedence over the shared chat credentials:
//   NANOGPT_TOPUP_BASE_URL  (falls back to NANOGPT_BASE_URL)
//   NANOGPT_TOPUP_API_KEY   (falls back to NANOGPT_API_KEY)
//
// The top-up endpoint path can be overridden via NANOGPT_TOPUP_PATH
// (default: "/topup").

export class NanoGptTopupExecutor implements PaymentExecutor {
  readonly name = "nano_to";

  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly topupPath: string;

  constructor(baseUrl: string, apiKey: string, topupPath = "/topup") {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.apiKey = apiKey;
    this.topupPath = topupPath;
  }

  async execute(job: ProviderTopupJob): Promise<TopupExecutionResult> {
    const url = `${this.baseUrl}${this.topupPath}`;
    const body = JSON.stringify({ amount: job.amount_usd });

    console.log(`[topup-executor:nano_to] POST ${url} — amount=$${job.amount_usd} job=${job.id}`);

    let httpStatus: number | undefined;
    let rawText: string | undefined;

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json"
        },
        body,
        signal: AbortSignal.timeout(30_000)
      });

      httpStatus = response.status;
      rawText = await response.text().catch(() => "");

      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        // non-JSON response — keep rawText
      }

      const responseEnvelope = {
        http_status: httpStatus,
        job_id: job.id,
        amount_usd: job.amount_usd,
        tx_hash: parsed.tx_hash ?? parsed.transaction_id ?? parsed.txid ?? parsed.reference_id ?? null,
        status: parsed.status ?? null,
        amount_confirmed: parsed.amount ?? null,
        raw: rawText
      };

      if (!response.ok) {
        const errMsg = String(parsed.message ?? parsed.error ?? parsed.detail ?? `HTTP ${httpStatus}`);
        console.warn(`[topup-executor:nano_to] top-up failed HTTP ${httpStatus}: ${errMsg}`);
        return {
          success: false,
          response_json: JSON.stringify(responseEnvelope),
          error_message: errMsg
        };
      }

      console.log(`[topup-executor:nano_to] top-up succeeded HTTP ${httpStatus} tx_hash=${String(responseEnvelope.tx_hash ?? "n/a")}`);
      return {
        success: true,
        response_json: JSON.stringify(responseEnvelope),
        error_message: null
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error(`[topup-executor:nano_to] network error for job ${job.id}:`, errMsg);
      return {
        success: false,
        response_json: JSON.stringify({
          http_status: httpStatus ?? null,
          job_id: job.id,
          amount_usd: job.amount_usd,
          raw: rawText ?? null,
          network_error: errMsg
        }),
        error_message: errMsg
      };
    }
  }
}

// ── Factory: picks executor based on available environment variables ──────────

export function createDefaultExecutor(): PaymentExecutor {
  const baseUrl = (
    process.env.NANOGPT_TOPUP_BASE_URL ?? process.env.NANOGPT_BASE_URL ?? ""
  ).replace(/\/$/, "");
  const apiKey = process.env.NANOGPT_TOPUP_API_KEY ?? process.env.NANOGPT_API_KEY ?? "";
  const topupPath = process.env.NANOGPT_TOPUP_PATH ?? "/topup";

  if (!baseUrl || !apiKey) {
    console.warn("[topup-executor] NANOGPT credentials not configured — using StubPaymentExecutor");
    return new StubPaymentExecutor();
  }

  return new NanoGptTopupExecutor(baseUrl, apiKey, topupPath);
}

// ── Core job execution logic (provider-agnostic) ──────────────────────────────

export async function executeTopupJob(
  deps: AppDeps,
  job: ProviderTopupJob,
  executor: PaymentExecutor
): Promise<{ attempt: ProviderTopupAttempt; final_status: "succeeded" | "failed" }> {
  const nowIso = deps.now().toISOString();

  await deps.repositories.providerTopupJobs.updateStatus(
    job.id,
    "processing",
    null,
    null,
    nowIso
  );

  let result: TopupExecutionResult;
  try {
    result = await executor.execute(job);
  } catch (err) {
    result = {
      success: false,
      response_json: "{}",
      error_message: err instanceof Error ? err.message : String(err)
    };
  }

  const finishedAt = deps.now().toISOString();
  const finalStatus = result.success ? "succeeded" : "failed";

  const attempt: ProviderTopupAttempt = {
    id: crypto.randomUUID(),
    job_id: job.id,
    executor: executor.name as ProviderTopupAttempt["executor"],
    status: finalStatus,
    response_json: result.response_json,
    error_message: result.error_message,
    attempted_at: finishedAt
  };

  await deps.repositories.providerTopupAttempts.insert(attempt);
  await deps.repositories.providerTopupJobs.updateStatus(
    job.id,
    finalStatus,
    finishedAt,
    result.error_message,
    finishedAt
  );

  console.log(`[topup-executor] job ${job.id} → ${finalStatus} via ${executor.name}`);
  return { attempt, final_status: finalStatus };
}
