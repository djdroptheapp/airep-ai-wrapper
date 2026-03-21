import crypto from "node:crypto";
import type { AppDeps, Entitlement, RevenueCatEvent } from "../types.js";
import { checkAndMaybeTopUp } from "./balance-monitor.js";

export interface RevenueCatPayload {
  event: {
    id: string;
    app_user_id: string;
    type: string;
    environment: string;
    will_renew: boolean;
    expiration_at_ms: number;
  };
}

export async function projectRevenueCatWebhook(
  deps: AppDeps,
  payload: RevenueCatPayload,
  nowIso: string
): Promise<void> {
  const eventId = payload.event.id;
  if (await deps.repositories.revenuecatWebhookEvents.exists(eventId)) {
    return;
  }

  const event: RevenueCatEvent = {
    event_id: eventId,
    environment: payload.event.environment,
    payload_hash: crypto
      .createHash("sha256")
      .update(JSON.stringify(payload))
      .digest("hex"),
    received_at: nowIso,
    processed_at: nowIso,
    status: "processed"
  };
  await deps.repositories.revenuecatWebhookEvents.upsert(event);

  const user = (await deps.repositories.users.list()).find(
    (candidate) => candidate.revenuecat_app_user_id === payload.event.app_user_id
  );
  if (!user) {
    return;
  }

  const entitlement: Entitlement = {
    user_id: user.id,
    plan_id: "pro_monthly",
    status: "active",
    will_renew: payload.event.will_renew,
    expires_at: new Date(payload.event.expiration_at_ms).toISOString(),
    grace_until: null,
    synced_at: nowIso,
    rc_event_id: eventId,
    cap_override: null
  };
  await deps.repositories.entitlements.upsert(entitlement);

  checkAndMaybeTopUp(deps, "rc_entitlement", {
    rc_event_id: eventId,
    user_id: user.id,
    plan_id: entitlement.plan_id
  }).catch((err) => {
    console.error("[billing] balance check after entitlement failed:", err instanceof Error ? err.message : String(err));
  });
}
