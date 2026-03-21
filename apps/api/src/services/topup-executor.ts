import type { AppDeps, ProviderTopupAttempt, ProviderTopupJob, TopupErrorCode, TopupExecutor } from "../types.js";

// ── Result types ──────────────────────────────────────────────────────────────

export interface TopupExecutionResult {
  success: boolean;
  error_code: TopupErrorCode | null;
  error_message: string | null;
  response_json: string;
}

// The structured payload stored in `response_json` on every attempt.
// Allows operators to reconstruct exactly what happened.
export interface TopupResponseEnvelope {
  executor: string;
  endpoint_url: string | null;
  http_status: number | null;
  job_id: string;
  amount_usd: number;
  error_code: TopupErrorCode | null;
  tx_hash: string | null;
  status_from_provider: string | null;
  amount_confirmed: number | null;
  raw: string | null;
  note: string | null;
}

// ── Executor interface ────────────────────────────────────────────────────────

export interface PaymentExecutor {
  /** Short identifier stored in the DB attempt row. */
  readonly name: TopupExecutor;

  /** Human-readable description of which endpoint/transport this executor targets.
   *  Used in admin responses so operators immediately see what was called. */
  readonly endpointDescription: string;

  execute(job: ProviderTopupJob): Promise<TopupExecutionResult>;
}

// ── Error code classification helper ─────────────────────────────────────────

function classifyHttpError(status: number): TopupErrorCode {
  if (status === 404) return "endpoint_not_found";
  if (status === 401 || status === 403) return "auth_error";
  return "provider_rejected";
}

// ── NotConfiguredExecutor ─────────────────────────────────────────────────────
//
// The safe default when no real executor is configured.
// Always fails explicitly — never simulates success.
// Records a structured error so operators know exactly why.

export class NotConfiguredExecutor implements PaymentExecutor {
  readonly name = "not_configured" as const;
  readonly endpointDescription = "none — executor not configured";

  async execute(job: ProviderTopupJob): Promise<TopupExecutionResult> {
    const note =
      "No payment executor is configured. " +
      "To enable real top-ups, set NANOGPT_BASE_URL and NANOGPT_API_KEY " +
      "(or NANOGPT_TOPUP_BASE_URL / NANOGPT_TOPUP_API_KEY for a dedicated top-up account). " +
      "Then verify the correct top-up path and set NANOGPT_TOPUP_PATH if needed.";

    console.warn(`[topup-executor:not_configured] refusing to execute job ${job.id} — executor not configured`);

    const envelope: TopupResponseEnvelope = {
      executor: this.name,
      endpoint_url: null,
      http_status: null,
      job_id: job.id,
      amount_usd: job.amount_usd,
      error_code: "executor_not_configured",
      tx_hash: null,
      status_from_provider: null,
      amount_confirmed: null,
      raw: null,
      note
    };

    return {
      success: false,
      error_code: "executor_not_configured",
      error_message: "Executor not configured — no payment transport available",
      response_json: JSON.stringify(envelope)
    };
  }
}

// ── StubPaymentExecutor ───────────────────────────────────────────────────────
//
// Simulates a successful top-up without making a real HTTP call.
// ONLY for development/test use when explicitly requested.
// NOT the default — use NotConfiguredExecutor as the default when unconfigured.

export class StubPaymentExecutor implements PaymentExecutor {
  readonly name = "stub" as const;
  readonly endpointDescription = "stub — simulated success (dev/test only)";

  async execute(job: ProviderTopupJob): Promise<TopupExecutionResult> {
    console.log(`[topup-executor:stub] simulating top-up of $${job.amount_usd} for provider ${job.provider}`);

    const envelope: TopupResponseEnvelope = {
      executor: this.name,
      endpoint_url: null,
      http_status: null,
      job_id: job.id,
      amount_usd: job.amount_usd,
      error_code: null,
      tx_hash: `stub-tx-${job.id}`,
      status_from_provider: "simulated",
      amount_confirmed: job.amount_usd,
      raw: null,
      note: "Simulated success — stub executor. Real payment was NOT processed."
    };

    return {
      success: true,
      error_code: null,
      error_message: null,
      response_json: JSON.stringify(envelope)
    };
  }
}

// ── NanoGptDirectTopupExecutor ────────────────────────────────────────────────
//
// Makes a real HTTP call to the NanoGPT top-up endpoint.
//
// Status: ENDPOINT PATH UNCONFIRMED — NanoGPT returned HTTP 404 at /topup.
//         Do not enable in production until the correct path is confirmed.
//         Override via NANOGPT_TOPUP_PATH env var when confirmed.
//
// Expected API call:
//   POST ${baseUrl}${path}
//   Authorization: Bearer <apiKey>
//   Content-Type: application/json
//   Body: { "amount": <amount_usd> }
//
// Successful response extracts (whichever field the API provides):
//   tx_hash | transaction_id | txid | reference_id → stored as tx_hash
//   status → status_from_provider
//   amount → amount_confirmed
//
// Error classification:
//   HTTP 404 → endpoint_not_found  (wrong path — update NANOGPT_TOPUP_PATH)
//   HTTP 401/403 → auth_error      (wrong API key)
//   HTTP 4xx/5xx → provider_rejected
//   fetch() throws → network_error (DNS failure, timeout, TLS error, etc.)
//
// Env var precedence (most specific wins):
//   NANOGPT_TOPUP_BASE_URL / NANOGPT_TOPUP_API_KEY — dedicated top-up credentials
//   NANOGPT_BASE_URL / NANOGPT_API_KEY             — shared chat credentials
//   NANOGPT_TOPUP_PATH                             — top-up path (default: /topup)

export class NanoGptDirectTopupExecutor implements PaymentExecutor {
  readonly name = "nano_direct" as const;

  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly topupPath: string;

  constructor(baseUrl: string, apiKey: string, topupPath = "/topup") {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.apiKey = apiKey;
    this.topupPath = topupPath;
  }

  get endpointDescription(): string {
    return `${this.baseUrl}${this.topupPath}`;
  }

  async execute(job: ProviderTopupJob): Promise<TopupExecutionResult> {
    const url = this.endpointDescription;
    const body = JSON.stringify({ amount: job.amount_usd });

    console.log(`[topup-executor:nano_direct] POST ${url} — amount=$${job.amount_usd} job=${job.id}`);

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
        // non-JSON response — rawText preserved
      }

      const txHash = (parsed.tx_hash ?? parsed.transaction_id ?? parsed.txid ?? parsed.reference_id ?? null) as string | null;
      const statusFromProvider = (parsed.status ?? null) as string | null;
      const amountConfirmed = (parsed.amount ?? null) as number | null;

      const envelope: TopupResponseEnvelope = {
        executor: this.name,
        endpoint_url: url,
        http_status: httpStatus,
        job_id: job.id,
        amount_usd: job.amount_usd,
        error_code: null,
        tx_hash: txHash,
        status_from_provider: statusFromProvider,
        amount_confirmed: amountConfirmed,
        raw: rawText,
        note: null
      };

      if (!response.ok) {
        const errorCode = classifyHttpError(httpStatus);
        const errMsg =
          String(parsed.message ?? parsed.error ?? parsed.detail ?? `HTTP ${httpStatus}`);

        console.warn(`[topup-executor:nano_direct] ${errorCode} HTTP ${httpStatus}: ${errMsg} — url=${url}`);

        return {
          success: false,
          error_code: errorCode,
          error_message: errMsg,
          response_json: JSON.stringify({ ...envelope, error_code: errorCode })
        };
      }

      console.log(`[topup-executor:nano_direct] succeeded HTTP ${httpStatus} tx_hash=${String(txHash ?? "n/a")}`);
      return {
        success: true,
        error_code: null,
        error_message: null,
        response_json: JSON.stringify(envelope)
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error(`[topup-executor:nano_direct] network_error for job ${job.id}: ${errMsg}`);

      const envelope: TopupResponseEnvelope = {
        executor: this.name,
        endpoint_url: url,
        http_status: httpStatus ?? null,
        job_id: job.id,
        amount_usd: job.amount_usd,
        error_code: "network_error",
        tx_hash: null,
        status_from_provider: null,
        amount_confirmed: null,
        raw: rawText ?? null,
        note: errMsg
      };

      return {
        success: false,
        error_code: "network_error",
        error_message: errMsg,
        response_json: JSON.stringify(envelope)
      };
    }
  }
}

// ── Factory: picks the appropriate executor based on available env vars ───────
//
// Decision tree:
//   1. If NANOGPT_BASE_URL + NANOGPT_API_KEY are set → NanoGptDirectTopupExecutor
//      (uses NANOGPT_TOPUP_BASE_URL / NANOGPT_TOPUP_API_KEY if present, falls back to shared creds)
//   2. Otherwise → NotConfiguredExecutor (fails clearly — never pretends success)

export function createDefaultExecutor(): PaymentExecutor {
  const baseUrl = (
    process.env.NANOGPT_TOPUP_BASE_URL ?? process.env.NANOGPT_BASE_URL ?? ""
  ).replace(/\/$/, "");
  const apiKey = process.env.NANOGPT_TOPUP_API_KEY ?? process.env.NANOGPT_API_KEY ?? "";
  const topupPath = process.env.NANOGPT_TOPUP_PATH ?? "/topup";

  if (!baseUrl || !apiKey) {
    console.warn("[topup-executor] credentials not configured — using NotConfiguredExecutor (no payment will be made)");
    return new NotConfiguredExecutor();
  }

  console.log(`[topup-executor] using NanoGptDirectTopupExecutor → ${baseUrl}${topupPath}`);
  return new NanoGptDirectTopupExecutor(baseUrl, apiKey, topupPath);
}

// ── Core job execution (provider-agnostic orchestration) ──────────────────────
//
// Handles the state machine transitions regardless of which executor is used:
//   pending → processing → succeeded | failed
//
// Every execution writes an attempt row with:
//   - executor name
//   - full response_json envelope (endpoint_url, http_status, error_code, tx_hash, raw)
//   - error_message (null on success)
//
// Returns the attempt and final status for the caller to include in API responses.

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
    const errMsg = err instanceof Error ? err.message : String(err);
    const envelope: TopupResponseEnvelope = {
      executor: executor.name,
      endpoint_url: executor.endpointDescription,
      http_status: null,
      job_id: job.id,
      amount_usd: job.amount_usd,
      error_code: "network_error",
      tx_hash: null,
      status_from_provider: null,
      amount_confirmed: null,
      raw: null,
      note: `Unhandled executor error: ${errMsg}`
    };
    result = {
      success: false,
      error_code: "network_error",
      error_message: errMsg,
      response_json: JSON.stringify(envelope)
    };
  }

  const finishedAt = deps.now().toISOString();
  const finalStatus = result.success ? "succeeded" : "failed";

  const attempt: ProviderTopupAttempt = {
    id: crypto.randomUUID(),
    job_id: job.id,
    executor: executor.name,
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

  console.log(`[topup-executor] job ${job.id} → ${finalStatus} via ${executor.name} (error_code=${result.error_code ?? "none"})`);
  return { attempt, final_status: finalStatus };
}
