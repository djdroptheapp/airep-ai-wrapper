import type { AppDeps, ProviderTopupAttempt, ProviderTopupJob, TopupErrorCode, TopupExecutor } from "../types.js";

// ── Result types ──────────────────────────────────────────────────────────────

export interface TopupExecutionResult {
  success: boolean;
  error_code: TopupErrorCode | null;
  error_message: string | null;
  response_json: string;
}

// The structured payload stored in `response_json` on every attempt.
// Allows operators to reconstruct exactly what happened and what reconciliation
// evidence exists.
export interface TopupResponseEnvelope {
  executor: string;
  endpoint_url: string | null;
  http_status: number | null;
  job_id: string;
  amount_usd: number;
  error_code: TopupErrorCode | null;
  note: string | null;

  // Direct-endpoint fields (nano_direct executor)
  tx_hash: string | null;
  status_from_provider: string | null;
  amount_confirmed: number | null;
  raw: string | null;

  // XNO direct-deposit fields (nano_xno_deposit executor)
  xno?: {
    deposit_address: string | null;
    balance_before_raw: string | null;
    balance_after_raw: string | null;
    amount_raw_estimated: string | null;
    sent_tx_hash: string | null;
    receive_nano_response_before: ReceiveNanoResponse | null;
    receive_nano_response_after: ReceiveNanoResponse | null;
    received_blocks: unknown[];
    failed_receivable_blocks: unknown[];
    reconciliation_status: "confirmed" | "unconfirmed" | "skipped" | "failed" | null;
    reconciliation_note: string | null;
  };
}

// Shape returned by POST /api/receive-nano on nano-gpt.com
export interface ReceiveNanoResponse {
  receivedBlocks: string[];
  failedReceivableBlocks: string[];
  balance: string;
  accountOpenedBy: string;
}

// ── Executor interface ────────────────────────────────────────────────────────

export interface PaymentExecutor {
  readonly name: TopupExecutor;
  readonly endpointDescription: string;
  execute(job: ProviderTopupJob): Promise<TopupExecutionResult>;
}

// ── Error code classification (HTTP → TopupErrorCode) ─────────────────────────

function classifyHttpError(status: number): TopupErrorCode {
  if (status === 404) return "endpoint_not_found";
  if (status === 401 || status === 403) return "auth_error";
  return "provider_rejected";
}

// ── NotConfiguredExecutor ─────────────────────────────────────────────────────
//
// Safe default when no real executor is configured.
// Always fails explicitly — never simulates success.

export class NotConfiguredExecutor implements PaymentExecutor {
  readonly name = "not_configured" as const;
  readonly endpointDescription = "none — executor not configured";

  async execute(job: ProviderTopupJob): Promise<TopupExecutionResult> {
    const note =
      "No payment executor is configured. " +
      "Set NANOGPT_BASE_URL and NANOGPT_API_KEY. " +
      "Then set NANOGPT_NANO_DEPOSIT_ADDRESS (from your NanoGPT account settings) " +
      "and NANO_WALLET_SEED + NANO_NODE_RPC_URL for the sending wallet.";

    console.warn(`[topup-executor:not_configured] refusing to execute job ${job.id} — executor not configured`);

    const envelope: TopupResponseEnvelope = {
      executor: this.name,
      endpoint_url: null,
      http_status: null,
      job_id: job.id,
      amount_usd: job.amount_usd,
      error_code: "executor_not_configured",
      note,
      tx_hash: null,
      status_from_provider: null,
      amount_confirmed: null,
      raw: null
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
// Simulates a successful top-up without any real HTTP call.
// ONLY for dev/test when explicitly instantiated. NOT the default.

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
      note: "Simulated success — stub executor. Real payment was NOT processed.",
      tx_hash: `stub-tx-${job.id}`,
      status_from_provider: "simulated",
      amount_confirmed: job.amount_usd,
      raw: null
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
// Attempts a direct top-up via POST ${baseUrl}/topup.
//
// Status: ENDPOINT PATH UNCONFIRMED — returned HTTP 404 at /topup.
// Use NanoGptXnoDepositExecutor (below) for the correct deposit flow.
// This executor is preserved for comparison if NanoGPT adds a direct credit API.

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
      try { parsed = JSON.parse(rawText) as Record<string, unknown>; } catch { }

      const txHash = (parsed.tx_hash ?? parsed.transaction_id ?? parsed.txid ?? parsed.reference_id ?? null) as string | null;

      const envelope: TopupResponseEnvelope = {
        executor: this.name,
        endpoint_url: url,
        http_status: httpStatus,
        job_id: job.id,
        amount_usd: job.amount_usd,
        error_code: null,
        note: null,
        tx_hash: txHash,
        status_from_provider: (parsed.status ?? null) as string | null,
        amount_confirmed: (parsed.amount ?? null) as number | null,
        raw: rawText
      };

      if (!response.ok) {
        const errorCode = classifyHttpError(httpStatus);
        const errMsg = String(parsed.message ?? parsed.error ?? parsed.detail ?? `HTTP ${httpStatus}`);
        console.warn(`[topup-executor:nano_direct] ${errorCode} HTTP ${httpStatus}: ${errMsg}`);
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
      return {
        success: false,
        error_code: "network_error",
        error_message: errMsg,
        response_json: JSON.stringify({
          executor: this.name,
          endpoint_url: url,
          http_status: httpStatus ?? null,
          job_id: job.id,
          amount_usd: job.amount_usd,
          error_code: "network_error",
          note: errMsg,
          tx_hash: null, status_from_provider: null, amount_confirmed: null, raw: rawText ?? null
        } satisfies TopupResponseEnvelope)
      };
    }
  }
}

// ── NanoGptXnoDepositExecutor ─────────────────────────────────────────────────
//
// Implements the correct NanoGPT credit top-up flow via XNO direct deposit:
//
//   Step 1 — Validate deposit address
//     Source: NANOGPT_NANO_DEPOSIT_ADDRESS env var
//     Operator must copy this from their NanoGPT account settings page.
//     Error if missing: deposit_address_not_configured
//
//   Step 2 — Balance before (reconciliation baseline)
//     POST https://nano-gpt.com/api/receive-nano
//     Authorization: Bearer <NANOGPT_API_KEY>
//     Captures: balance_before_raw, any pending receivables already waiting
//     VERIFIED: this endpoint returns {receivedBlocks, failedReceivableBlocks, balance, accountOpenedBy}
//
//   Step 3 — Send XNO to deposit address
//     Requires: NANO_WALLET_SEED (sender seed) + NANO_NODE_RPC_URL (Nano RPC endpoint)
//     Error if missing: nano_wallet_not_configured
//     Implementation: nanocurrency RPC call (requires external node)
//     BOUNDARY: not yet implemented — fails explicitly at this step without the above secrets
//
//   Step 4 — Trigger receive on NanoGPT side
//     POST https://nano-gpt.com/api/receive-nano (same endpoint)
//     NanoGPT scans for pending blocks and credits the account
//     Captures: received_blocks, failed_receivable_blocks, balance_after_raw
//     VERIFIED: endpoint accessible; will show block reception once XNO is sent
//
//   Step 5 — Reconcile
//     If balance_after_raw > balance_before_raw → reconciliation_status: "confirmed"
//     If blocks received but balance unchanged → reconciliation_status: "unconfirmed"
//     If no change → reconciliation_status: "failed" + error_code: reconciliation_failed
//
// Verified endpoints:
//   POST https://nano-gpt.com/api/receive-nano  (no /api/v1/ prefix)
//
// Required env vars (none of which are currently configured):
//   NANOGPT_NANO_DEPOSIT_ADDRESS  — XNO address from NanoGPT account settings
//   NANO_WALLET_SEED              — 64-char hex seed for the sender Nano wallet
//   NANO_NODE_RPC_URL             — URL of a Nano node RPC (e.g. https://proxy.nanos.cc/proxy)
//
// USD → raw XNO conversion uses a fixed rate env var NANO_USD_RATE
// (raw = amount_usd / rate * 10^30, rounded). If not set, raw is estimated
// from amount_usd / 0.0015 (conservative rate).

const NANO_RAW_PER_NANO = BigInt("1000000000000000000000000000000"); // 10^30
const RECEIVE_NANO_URL = "https://nano-gpt.com/api/receive-nano";

async function callReceiveNano(apiKey: string): Promise<{ ok: boolean; data: ReceiveNanoResponse | null; rawText: string; httpStatus: number }> {
  try {
    const res = await fetch(RECEIVE_NANO_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: "{}",
      signal: AbortSignal.timeout(30_000)
    });
    const rawText = await res.text().catch(() => "");
    let data: ReceiveNanoResponse | null = null;
    try { data = JSON.parse(rawText) as ReceiveNanoResponse; } catch { }
    return { ok: res.ok, data, rawText, httpStatus: res.status };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, data: null, rawText: msg, httpStatus: 0 };
  }
}

function estimateRawAmount(amountUsd: number): string {
  const rateStr = process.env.NANO_USD_RATE ?? "";
  const rate = rateStr ? parseFloat(rateStr) : 0.0015;
  const nanoAmount = amountUsd / rate;
  const raw = BigInt(Math.floor(nanoAmount * 1e6)) * (NANO_RAW_PER_NANO / BigInt(1e6));
  return raw.toString();
}

export class NanoGptXnoDepositExecutor implements PaymentExecutor {
  readonly name = "nano_xno_deposit" as const;
  readonly endpointDescription = `POST ${RECEIVE_NANO_URL} (XNO direct deposit flow)`;

  private readonly apiKey: string;
  private readonly depositAddress: string | null;
  private readonly walletSeed: string | null;
  private readonly nanoNodeRpcUrl: string | null;

  constructor(opts: {
    apiKey: string;
    depositAddress: string | null;
    walletSeed: string | null;
    nanoNodeRpcUrl: string | null;
  }) {
    this.apiKey = opts.apiKey;
    this.depositAddress = opts.depositAddress;
    this.walletSeed = opts.walletSeed;
    this.nanoNodeRpcUrl = opts.nanoNodeRpcUrl;
  }

  async execute(job: ProviderTopupJob): Promise<TopupExecutionResult> {
    const rawEstimated = estimateRawAmount(job.amount_usd);

    const baseEnvelope = (): TopupResponseEnvelope => ({
      executor: this.name,
      endpoint_url: RECEIVE_NANO_URL,
      http_status: null,
      job_id: job.id,
      amount_usd: job.amount_usd,
      error_code: null,
      note: null,
      tx_hash: null,
      status_from_provider: null,
      amount_confirmed: null,
      raw: null,
      xno: {
        deposit_address: this.depositAddress,
        balance_before_raw: null,
        balance_after_raw: null,
        amount_raw_estimated: rawEstimated,
        sent_tx_hash: null,
        receive_nano_response_before: null,
        receive_nano_response_after: null,
        received_blocks: [],
        failed_receivable_blocks: [],
        reconciliation_status: null,
        reconciliation_note: null
      }
    });

    // ── STEP 1: Validate deposit address ─────────────────────────────────────
    if (!this.depositAddress) {
      const note =
        "NANOGPT_NANO_DEPOSIT_ADDRESS is not set. " +
        "To find your XNO deposit address: log into nano-gpt.com → Account Settings → Deposit XNO. " +
        "Copy the Nano address and set it as NANOGPT_NANO_DEPOSIT_ADDRESS.";
      console.warn(`[topup-executor:nano_xno_deposit] deposit_address_not_configured — job ${job.id}`);
      const envelope = baseEnvelope();
      envelope.error_code = "deposit_address_not_configured";
      envelope.note = note;
      return {
        success: false,
        error_code: "deposit_address_not_configured",
        error_message: "XNO deposit address not configured",
        response_json: JSON.stringify(envelope)
      };
    }

    // ── STEP 2: Balance before / probe pending receivables ────────────────────
    console.log(`[topup-executor:nano_xno_deposit] step 2 — calling receive-nano (balance before) job=${job.id}`);
    const beforeResult = await callReceiveNano(this.apiKey);

    const envelope = baseEnvelope();
    envelope.xno!.receive_nano_response_before = beforeResult.data;
    envelope.xno!.balance_before_raw = beforeResult.data?.balance ?? null;
    envelope.xno!.received_blocks = beforeResult.data?.receivedBlocks ?? [];
    envelope.xno!.failed_receivable_blocks = beforeResult.data?.failedReceivableBlocks ?? [];

    if (!beforeResult.ok || !beforeResult.data) {
      const errorCode = beforeResult.httpStatus === 0
        ? "network_error"
        : classifyHttpError(beforeResult.httpStatus);
      console.warn(`[topup-executor:nano_xno_deposit] receive-nano (before) failed HTTP ${beforeResult.httpStatus}: ${beforeResult.rawText}`);
      envelope.error_code = errorCode;
      envelope.note = `receive-nano (before) failed: ${beforeResult.rawText}`;
      envelope.http_status = beforeResult.httpStatus;
      return {
        success: false,
        error_code: errorCode,
        error_message: `POST ${RECEIVE_NANO_URL} failed: ${beforeResult.rawText}`,
        response_json: JSON.stringify(envelope)
      };
    }

    console.log(`[topup-executor:nano_xno_deposit] balance_before=${envelope.xno!.balance_before_raw} receivedBlocks=${envelope.xno!.received_blocks.length}`);

    // ── STEP 3: Validate Nano wallet configuration ────────────────────────────
    //
    // Sending XNO requires:
    //   NANO_WALLET_SEED    — 64-char hex seed of the sender's Nano account
    //   NANO_NODE_RPC_URL   — Nano node RPC endpoint for broadcast
    //
    // These secrets are NOT currently configured in this environment.
    // Failing explicitly here — never pretend the send happened.
    if (!this.walletSeed || !this.nanoNodeRpcUrl) {
      const missing = [
        !this.walletSeed ? "NANO_WALLET_SEED" : null,
        !this.nanoNodeRpcUrl ? "NANO_NODE_RPC_URL" : null
      ].filter(Boolean).join(", ");

      const note =
        `Nano wallet not configured (missing: ${missing}). ` +
        "To complete the XNO send step: " +
        "1. Set NANO_WALLET_SEED to the 64-char hex seed of a Nano account with sufficient XNO balance. " +
        "2. Set NANO_NODE_RPC_URL to a Nano node RPC URL (e.g. https://proxy.nanos.cc/proxy or your own node). " +
        `Deposit address confirmed: ${this.depositAddress}. ` +
        `Amount to send: ~${rawEstimated} raw (≈ $${job.amount_usd} USD at current estimate).`;

      console.warn(`[topup-executor:nano_xno_deposit] nano_wallet_not_configured — ${missing} — job ${job.id}`);

      envelope.error_code = "nano_wallet_not_configured";
      envelope.note = note;
      envelope.xno!.reconciliation_status = "skipped";
      envelope.xno!.reconciliation_note = "Send step skipped — wallet not configured";

      return {
        success: false,
        error_code: "nano_wallet_not_configured",
        error_message: `Nano wallet not configured (missing: ${missing})`,
        response_json: JSON.stringify(envelope)
      };
    }

    // ── STEP 4: Send XNO ──────────────────────────────────────────────────────
    //
    // Implementation requires nanocurrency library + node RPC.
    // This section is a placeholder — it will be implemented once the above
    // wallet secrets are configured and the integration is validated in staging.
    //
    // The send would:
    //   1. Derive the sender account from NANO_WALLET_SEED
    //   2. Fetch the sender's frontier block from the Nano node
    //   3. Build a send block to NANOGPT_NANO_DEPOSIT_ADDRESS for rawEstimated
    //   4. Sign the block with the private key derived from NANO_WALLET_SEED
    //   5. Broadcast the block to the network via NANO_NODE_RPC_URL
    //   6. Record the resulting block hash as sent_tx_hash
    //
    // For now: fail explicitly so this boundary is visible.

    const nanoSendNote =
      "Nano send implementation requires the nanocurrency library and wallet RPC integration. " +
      "NANO_WALLET_SEED and NANO_NODE_RPC_URL are configured but the send is not yet implemented. " +
      "Next step: implement send block construction, signing, and broadcast.";

    console.warn(`[topup-executor:nano_xno_deposit] nano_send_failed (not yet implemented) — job ${job.id}`);

    envelope.error_code = "nano_send_failed";
    envelope.note = nanoSendNote;
    envelope.xno!.reconciliation_status = "skipped";
    envelope.xno!.reconciliation_note = "Send step not yet implemented";

    return {
      success: false,
      error_code: "nano_send_failed",
      error_message: "Nano send not yet implemented",
      response_json: JSON.stringify(envelope)
    };

    // ── STEP 5: Trigger receive on NanoGPT side ───────────────────────────────
    // (reached only after a successful send — implementation pending above)
    //
    // POST https://nano-gpt.com/api/receive-nano
    // NanoGPT scans for pending blocks on the deposit address and credits the account.
    //
    // const afterResult = await callReceiveNano(this.apiKey);
    // envelope.xno!.receive_nano_response_after = afterResult.data;
    // envelope.xno!.balance_after_raw = afterResult.data?.balance ?? null;
    // envelope.xno!.received_blocks = afterResult.data?.receivedBlocks ?? [];
    //
    // ── STEP 6: Reconcile ─────────────────────────────────────────────────────
    // const balBefore = BigInt(envelope.xno!.balance_before_raw ?? "0");
    // const balAfter  = BigInt(afterResult.data?.balance ?? "0");
    //
    // if (balAfter > balBefore) {
    //   envelope.xno!.reconciliation_status = "confirmed";
    //   envelope.amount_confirmed = job.amount_usd;
    //   return { success: true, error_code: null, error_message: null, ... };
    // } else if (afterResult.data?.receivedBlocks.length) {
    //   envelope.xno!.reconciliation_status = "unconfirmed";
    //   // blocks received but balance string not yet updated — treat as ok
    // } else {
    //   envelope.xno!.reconciliation_status = "failed";
    //   return { success: false, error_code: "reconciliation_failed", ... };
    // }
  }
}

// ── Factory ───────────────────────────────────────────────────────────────────
//
// Decision tree:
//   1. NANOGPT_BASE_URL + NANOGPT_API_KEY set → NanoGptXnoDepositExecutor
//      (the correct flow for adding NanoGPT credit via XNO)
//   2. Otherwise → NotConfiguredExecutor (explicit failure, never pretends success)
//
// NanoGptXnoDepositExecutor will itself fail at step 1 or 3 if the optional
// deposit-address / wallet secrets are not configured, with clear error codes.
//
// NanoGptDirectTopupExecutor is not the default — it hit HTTP 404 at /topup.
// It can be instantiated explicitly if NanoGPT adds a direct credit API later.

export function createDefaultExecutor(): PaymentExecutor {
  const baseUrl = (
    process.env.NANOGPT_TOPUP_BASE_URL ?? process.env.NANOGPT_BASE_URL ?? ""
  ).replace(/\/$/, "");
  const apiKey = process.env.NANOGPT_TOPUP_API_KEY ?? process.env.NANOGPT_API_KEY ?? "";

  if (!baseUrl || !apiKey) {
    console.warn("[topup-executor] credentials not configured — using NotConfiguredExecutor");
    return new NotConfiguredExecutor();
  }

  const depositAddress = process.env.NANOGPT_NANO_DEPOSIT_ADDRESS ?? null;
  const walletSeed = process.env.NANO_WALLET_SEED ?? null;
  const nanoNodeRpcUrl = process.env.NANO_NODE_RPC_URL ?? null;

  console.log(
    `[topup-executor] using NanoGptXnoDepositExecutor — deposit_address=${depositAddress ? "set" : "NOT SET"} wallet_seed=${walletSeed ? "set" : "NOT SET"} node_rpc=${nanoNodeRpcUrl ? "set" : "NOT SET"}`
  );

  return new NanoGptXnoDepositExecutor({ apiKey, depositAddress, walletSeed, nanoNodeRpcUrl });
}

// ── Core job execution (provider-agnostic orchestration) ──────────────────────

export async function executeTopupJob(
  deps: AppDeps,
  job: ProviderTopupJob,
  executor: PaymentExecutor
): Promise<{ attempt: ProviderTopupAttempt; final_status: "succeeded" | "failed" }> {
  const nowIso = deps.now().toISOString();

  await deps.repositories.providerTopupJobs.updateStatus(job.id, "processing", null, null, nowIso);

  let result: TopupExecutionResult;
  try {
    result = await executor.execute(job);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    result = {
      success: false,
      error_code: "network_error",
      error_message: errMsg,
      response_json: JSON.stringify({
        executor: executor.name,
        endpoint_url: executor.endpointDescription,
        http_status: null,
        job_id: job.id,
        amount_usd: job.amount_usd,
        error_code: "network_error",
        note: `Unhandled executor error: ${errMsg}`,
        tx_hash: null, status_from_provider: null, amount_confirmed: null, raw: null
      } satisfies TopupResponseEnvelope)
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
    job.id, finalStatus, finishedAt, result.error_message, finishedAt
  );

  console.log(`[topup-executor] job ${job.id} → ${finalStatus} via ${executor.name} (error_code=${result.error_code ?? "none"})`);
  return { attempt, final_status: finalStatus };
}
