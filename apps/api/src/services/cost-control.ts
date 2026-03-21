import type { AppEnv, CapState, UsageEvent, UsageState } from "../types.js";

function percentOfBudget(costUsd: number, budgetUsd: number): number {
  if (budgetUsd <= 0) {
    return 100;
  }

  return Math.round((costUsd / budgetUsd) * 100);
}

export function getUsageState(
  env: AppEnv,
  usageEvents: UsageEvent[],
  nowIso: string
): UsageState {
  const estimated_cost_usd = Number(
    usageEvents.reduce((sum, event) => sum + Number(event.actual_cost_usd), 0).toFixed(6)
  );
  const usage_percent = percentOfBudget(
    estimated_cost_usd,
    env.DEFAULT_MONTHLY_COST_BUDGET_USD
  );

  let cap_state: CapState = "normal";
  if (usage_percent >= env.HARD_CAP_PERCENT) {
    cap_state = "hard_stop";
  } else if (usage_percent >= env.DOWNGRADE_CAP_PERCENT) {
    cap_state = "downgraded";
  } else if (usage_percent >= env.SOFT_CAP_PERCENT) {
    cap_state = "soft_warning";
  }

  return {
    estimated_cost_usd,
    usage_percent,
    cap_state,
    reset_at: nowIso,
    messages_used: null,
    messages_quota: null
  };
}
