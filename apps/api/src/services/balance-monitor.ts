import type { AppDeps, ProviderTopupJob, TopupTrigger } from "../types.js";

export const PROVIDER = "nanogpt";
export const LOW_BALANCE_THRESHOLD_USD = 15;
export const TARGET_BALANCE_USD = 40;

export interface BalanceFetchResult {
  balance_usd: number;
  raw_response: string;
}

export interface CheckResult {
  balance_usd: number;
  snapshot_id: string;
  action: "noop" | "job_created" | "job_skipped_duplicate";
  job?: ProviderTopupJob;
}

export async function fetchProviderBalance(
  baseUrl: string,
  apiKey: string
): Promise<BalanceFetchResult> {
  const url = `${baseUrl}/balance`;
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8000)
    });

    if (!response.ok) {
      console.warn(`[balance-monitor] balance fetch HTTP ${response.status} — using 0`);
      return { balance_usd: 0, raw_response: JSON.stringify({ status: response.status }) };
    }

    const json = await response.json() as Record<string, unknown>;
    const balance_usd = Number(
      json.balance ?? json.balance_usd ?? json.amount ?? 0
    );
    return { balance_usd, raw_response: JSON.stringify(json) };
  } catch (err) {
    console.warn("[balance-monitor] balance fetch failed:", err instanceof Error ? err.message : String(err));
    return { balance_usd: 0, raw_response: JSON.stringify({ error: "fetch_failed" }) };
  }
}

export async function checkAndMaybeTopUp(
  deps: AppDeps,
  trigger: TopupTrigger,
  triggerMeta: Record<string, unknown>
): Promise<CheckResult> {
  const baseUrl = (process.env.NANOGPT_BASE_URL ?? "").replace(/\/$/, "");
  const apiKey = process.env.NANOGPT_API_KEY ?? "";

  const { balance_usd, raw_response } = await fetchProviderBalance(baseUrl, apiKey);

  const nowIso = deps.now().toISOString();
  const snapshotId = crypto.randomUUID();

  await deps.repositories.providerBalanceSnapshots.insert({
    id: snapshotId,
    provider: PROVIDER,
    balance_usd,
    raw_response,
    checked_at: nowIso
  });

  if (balance_usd >= LOW_BALANCE_THRESHOLD_USD) {
    console.log(`[balance-monitor] balance $${balance_usd} >= threshold $${LOW_BALANCE_THRESHOLD_USD} — noop`);
    return { balance_usd, snapshot_id: snapshotId, action: "noop" };
  }

  const existing = await deps.repositories.providerTopupJobs.findPendingOrProcessing(PROVIDER);
  if (existing) {
    console.log(`[balance-monitor] pending/processing job ${existing.id} already exists — skipping`);
    return { balance_usd, snapshot_id: snapshotId, action: "job_skipped_duplicate" };
  }

  const amount_usd = Math.max(0, TARGET_BALANCE_USD - balance_usd);
  const job: ProviderTopupJob = {
    id: crypto.randomUUID(),
    provider: PROVIDER,
    status: "pending",
    amount_usd,
    trigger,
    trigger_meta: JSON.stringify(triggerMeta),
    created_at: nowIso,
    updated_at: nowIso,
    completed_at: null,
    error_message: null
  };

  await deps.repositories.providerTopupJobs.insert(job);
  console.log(`[balance-monitor] created top-up job ${job.id} for $${amount_usd} (trigger: ${trigger})`);

  return { balance_usd, snapshot_id: snapshotId, action: "job_created", job };
}
