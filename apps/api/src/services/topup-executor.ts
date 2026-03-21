import type { AppDeps, ProviderTopupAttempt, ProviderTopupJob } from "../types.js";

export interface PaymentExecutor {
  name: string;
  execute(job: ProviderTopupJob): Promise<{ success: boolean; response_json: string; error_message: string | null }>;
}

export class StubPaymentExecutor implements PaymentExecutor {
  readonly name = "stub";

  async execute(job: ProviderTopupJob): Promise<{ success: boolean; response_json: string; error_message: string | null }> {
    console.log(`[topup-executor:stub] simulating top-up of $${job.amount_usd} for provider ${job.provider}`);
    const response = {
      stub: true,
      job_id: job.id,
      amount_usd: job.amount_usd,
      note: "Real nano.to payment not yet integrated"
    };
    return {
      success: true,
      response_json: JSON.stringify(response),
      error_message: null
    };
  }
}

export async function executeTopupJob(
  deps: AppDeps,
  job: ProviderTopupJob,
  executor: PaymentExecutor = new StubPaymentExecutor()
): Promise<void> {
  const nowIso = deps.now().toISOString();

  await deps.repositories.providerTopupJobs.updateStatus(
    job.id,
    "processing",
    null,
    null,
    nowIso
  );

  let result: { success: boolean; response_json: string; error_message: string | null };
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
  const attempt: ProviderTopupAttempt = {
    id: crypto.randomUUID(),
    job_id: job.id,
    executor: executor.name as ProviderTopupAttempt["executor"],
    status: result.success ? "succeeded" : "failed",
    response_json: result.response_json,
    error_message: result.error_message,
    attempted_at: finishedAt
  };

  await deps.repositories.providerTopupAttempts.insert(attempt);
  await deps.repositories.providerTopupJobs.updateStatus(
    job.id,
    result.success ? "succeeded" : "failed",
    finishedAt,
    result.error_message,
    finishedAt
  );

  console.log(`[topup-executor] job ${job.id} → ${attempt.status} via ${executor.name}`);
}
