import type { Pool } from "pg";
import type {
  ConversationRow,
  CostLedgerRow,
  DatabaseRepositories,
  EntitlementRow,
  MessageRow,
  ModelPricingSnapshotRow,
  RevenueCatWebhookEventRow,
  UsageEventRow,
  UserRow
} from "./types.js";

function mapSingle<T>(rows: T[]): T | null {
  return rows[0] ?? null;
}

export function createPgRepositories(pool: Pool): DatabaseRepositories {
  return {
    users: {
      async findById(id) {
        const result = await pool.query<UserRow>(
          "select * from users where id = $1 limit 1",
          [id]
        );
        return mapSingle(result.rows);
      },
      async findByInstallId(installId) {
        const result = await pool.query<UserRow>(
          "select * from users where install_id = $1 limit 1",
          [installId]
        );
        return mapSingle(result.rows);
      },
      async list() {
        const result = await pool.query<UserRow>("select * from users order by created_at asc");
        return result.rows;
      },
      async upsert(user) {
        await pool.query(
          `
            insert into users (
              id, install_id, revenuecat_app_user_id, apple_sub, status,
              locale, timezone, created_at, deleted_at
            ) values (
              $1, $2, $3, $4, $5, $6, $7, $8, $9
            )
            on conflict (install_id) do update set
              revenuecat_app_user_id = excluded.revenuecat_app_user_id,
              apple_sub = excluded.apple_sub,
              status = excluded.status,
              locale = excluded.locale,
              timezone = excluded.timezone,
              deleted_at = excluded.deleted_at
          `,
          [
            user.id,
            user.install_id,
            user.revenuecat_app_user_id,
            user.apple_sub,
            user.status,
            user.locale,
            user.timezone,
            user.created_at,
            user.deleted_at
          ]
        );
      }
    },
    entitlements: {
      async findByUserId(userId) {
        const result = await pool.query<EntitlementRow>(
          "select * from entitlements where user_id = $1 limit 1",
          [userId]
        );
        return mapSingle(result.rows);
      },
      async list() {
        const result = await pool.query<EntitlementRow>(
          "select * from entitlements order by synced_at desc"
        );
        return result.rows;
      },
      async upsert(entitlement) {
        await pool.query(
          `
            insert into entitlements (
              user_id, plan_id, status, will_renew, expires_at, grace_until,
              synced_at, rc_event_id, cap_override
            ) values (
              $1, $2, $3, $4, $5, $6, $7, $8, $9
            )
            on conflict (user_id) do update set
              plan_id = excluded.plan_id,
              status = excluded.status,
              will_renew = excluded.will_renew,
              expires_at = excluded.expires_at,
              grace_until = excluded.grace_until,
              synced_at = excluded.synced_at,
              rc_event_id = excluded.rc_event_id,
              cap_override = excluded.cap_override
          `,
          [
            entitlement.user_id,
            entitlement.plan_id,
            entitlement.status,
            entitlement.will_renew,
            entitlement.expires_at,
            entitlement.grace_until,
            entitlement.synced_at,
            entitlement.rc_event_id,
            entitlement.cap_override
          ]
        );
      }
    },
    conversations: {
      async upsert(conversation: ConversationRow) {
        await pool.query(
          `
            insert into conversations (
              id, user_id, title, default_model_id, last_message_at, deleted_at
            ) values (
              $1, $2, $3, $4, $5, $6
            )
            on conflict (id) do update set
              title = excluded.title,
              default_model_id = excluded.default_model_id,
              last_message_at = excluded.last_message_at,
              deleted_at = excluded.deleted_at
          `,
          [
            conversation.id,
            conversation.user_id,
            conversation.title,
            conversation.default_model_id,
            conversation.last_message_at,
            conversation.deleted_at
          ]
        );
      }
    },
    messages: {
      async insert(message: MessageRow) {
        await pool.query(
          `
            insert into messages (
              id, conversation_id, user_id, role, content, model_id,
              request_id, prompt_tokens, completion_tokens, created_at, deleted_at
            ) values (
              $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
            )
            on conflict (id) do nothing
          `,
          [
            message.id,
            message.conversation_id,
            message.user_id,
            message.role,
            message.content,
            message.model_id,
            message.request_id,
            message.prompt_tokens,
            message.completion_tokens,
            message.created_at,
            message.deleted_at
          ]
        );
      }
    },
    usageEvents: {
      async exists(requestId) {
        const result = await pool.query(
          "select 1 from usage_events where request_id = $1 limit 1",
          [requestId]
        );
        return (result.rowCount ?? 0) > 0;
      },
      async findByUserId(userId) {
        const result = await pool.query<UsageEventRow>(
          "select * from usage_events where user_id = $1 order by created_at desc",
          [userId]
        );
        return result.rows;
      },
      async list() {
        const result = await pool.query<UsageEventRow>(
          "select * from usage_events order by created_at desc"
        );
        return result.rows;
      },
      async upsert(event) {
        await pool.query(
          `
            insert into usage_events (
              request_id, user_id, conversation_id, model_id, status,
              prompt_tokens, completion_tokens, estimated_cost_usd,
              actual_cost_usd, cap_state, error_code, created_at
            ) values (
              $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
            )
            on conflict (request_id) do nothing
          `,
          [
            event.request_id,
            event.user_id,
            event.conversation_id,
            event.model_id,
            event.status,
            event.prompt_tokens,
            event.completion_tokens,
            event.estimated_cost_usd,
            event.actual_cost_usd,
            event.cap_state,
            event.error_code,
            event.created_at
          ]
        );
      }
    },
    revenuecatWebhookEvents: {
      async exists(eventId) {
        const result = await pool.query(
          "select 1 from revenuecat_webhook_events where event_id = $1 limit 1",
          [eventId]
        );
        return (result.rowCount ?? 0) > 0;
      },
      async list() {
        const result = await pool.query<RevenueCatWebhookEventRow>(
          "select * from revenuecat_webhook_events order by received_at desc"
        );
        return result.rows;
      },
      async upsert(event) {
        await pool.query(
          `
            insert into revenuecat_webhook_events (
              event_id, environment, payload_hash, received_at, processed_at, status
            ) values ($1, $2, $3, $4, $5, $6)
            on conflict (event_id) do update set
              environment = excluded.environment,
              payload_hash = excluded.payload_hash,
              received_at = excluded.received_at,
              processed_at = excluded.processed_at,
              status = excluded.status
          `,
          [
            event.event_id,
            event.environment,
            event.payload_hash,
            event.received_at,
            event.processed_at,
            event.status
          ]
        );
      }
    },
    costLedger: {
      async list() {
        const result = await pool.query<CostLedgerRow>(
          "select * from cost_ledger order by created_at desc"
        );
        return result.rows;
      },
      async insert(entry) {
        await pool.query(
          `
            insert into cost_ledger (
              usage_event_id, pricing_snapshot_id, cogs_usd, billable, reason, currency, created_at
            ) values ($1, $2, $3, $4, $5, $6, $7)
          `,
          [
            entry.usage_event_id,
            entry.pricing_snapshot_id,
            entry.cogs_usd,
            entry.billable,
            entry.reason,
            entry.currency,
            entry.created_at
          ]
        );
      }
    },
    modelPricingSnapshots: {
      async findLatestByModelId(modelId) {
        const result = await pool.query<ModelPricingSnapshotRow>(
          `
            select *
            from model_pricing_snapshots
            where model_id = $1
            order by effective_from desc
            limit 1
          `,
          [modelId]
        );
        return mapSingle(result.rows);
      },
      async list() {
        const result = await pool.query<ModelPricingSnapshotRow>(
          "select * from model_pricing_snapshots order by effective_from desc"
        );
        return result.rows;
      },
      async upsert(snapshot) {
        await pool.query(
          `
            insert into model_pricing_snapshots (
              id, provider, model_id, input_cost_per_1m, output_cost_per_1m,
              reasoning_cost_per_1m, effective_from, effective_to, fetched_at
            ) values (
              $1, $2, $3, $4, $5, $6, $7, $8, $9
            )
            on conflict (id) do update set
              provider = excluded.provider,
              model_id = excluded.model_id,
              input_cost_per_1m = excluded.input_cost_per_1m,
              output_cost_per_1m = excluded.output_cost_per_1m,
              reasoning_cost_per_1m = excluded.reasoning_cost_per_1m,
              effective_from = excluded.effective_from,
              effective_to = excluded.effective_to,
              fetched_at = excluded.fetched_at
          `,
          [
            snapshot.id,
            snapshot.provider,
            snapshot.model_id,
            snapshot.input_cost_per_1m,
            snapshot.output_cost_per_1m,
            snapshot.reasoning_cost_per_1m,
            snapshot.effective_from,
            snapshot.effective_to,
            snapshot.fetched_at
          ]
        );
      }
    }
  };
}
