import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { projectRevenueCatWebhook } from "./services/billing.js";
import { signSessionToken, verifySessionToken } from "./services/auth.js";
import { getUsageState } from "./services/cost-control.js";
import { checkAndMaybeTopUp } from "./services/balance-monitor.js";
import { createDefaultExecutor, executeTopupJob } from "./services/topup-executor.js";
import { createRuntimeDeps } from "./runtime.js";
import { DEFAULT_PRICING_SNAPSHOTS, computeUsdCost } from "./config/pricing.js";
import {
  BRAINSTORM_CLARIFY_PROMPT,
  BRAINSTORM_FORCE_PROMPT,
  buildBrainstormMessages,
  parseBrainstormResponse,
  type BrainstormSections
} from "./services/brainstorm.js";
import {
  runBrainstormOrchestration,
  BRAINSTORM_ORCHESTRATION_TIMEOUT_MS
} from "./services/brainstorm-orchestrator.js";
import type {
  AppDeps,
  AppEnv,
  Conversation,
  Entitlement,
  ModelDefinition,
  PricingSnapshot,
  UsageEvent,
  UsageState,
  User
} from "./types.js";

const WEB_DIST =
  process.env.WEB_DIST_PATH ?? path.resolve(process.cwd(), "../web/dist");

const FREE_QUOTA = 5;

const sessionSchema = z.object({
  install_id: z.string().min(1),
  platform: z.enum(["android", "ios", "web"]),
  app_version: z.string().min(1)
});

const chatSchema = z.object({
  conversation_id: z.string().optional(),
  model_id: z.string().optional(),
  mode: z.enum(["chat", "brainstorm"]).optional().default("chat"),
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().min(1)
    })
  ).min(1)
});

const brainstormSchema = z.object({
  topic: z.string().min(1).max(500),
  goal: z.string().min(1).max(500),
  context: z.string().max(1000).optional().default(""),
  constraints: z.string().max(1000).optional().default("")
});

interface AuthenticatedRequest extends Request {
  currentUser?: User;
}

async function currentUsageEvents(deps: AppDeps, userId: string): Promise<UsageEvent[]> {
  return deps.repositories.usageEvents.getByUserId(userId);
}

function countMonthlyMessages(events: UsageEvent[], now: Date): number {
  const startOfMonth = new Date(now);
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);
  return events.filter(
    (e) => e.status === "success" && new Date(e.created_at) >= startOfMonth
  ).length;
}

function getModelsForPlan(deps: AppDeps, planId: string): ModelDefinition[] {
  const isFree = planId === "free";
  return deps.models.filter(
    (m) => m.availability === "active" && (!isFree || m.min_plan === "free")
  );
}

async function getAllowedModels(
  env: AppEnv,
  deps: AppDeps,
  userId: string,
  planId: string
): Promise<ModelDefinition[]> {
  const usageState = getUsageState(
    env,
    await currentUsageEvents(deps, userId),
    deps.now().toISOString()
  );

  if (usageState.cap_state === "downgraded" || usageState.cap_state === "hard_stop") {
    return deps.models.filter((model) => model.id === env.DEFAULT_FALLBACK_MODEL_ID);
  }

  return getModelsForPlan(deps, planId);
}

async function getEnabledModelIds(
  deps: AppDeps,
  userId: string,
  allowedModels: ModelDefinition[]
): Promise<string[]> {
  const prefs = await deps.repositories.userModelPrefs.findByUserId(userId);
  const disabledIds = new Set(prefs.filter((p) => !p.enabled).map((p) => p.model_id));
  return allowedModels.filter((m) => !disabledIds.has(m.id)).map((m) => m.id);
}

function buildUsageState(
  base: Omit<UsageState, "messages_used" | "messages_quota">,
  allEvents: UsageEvent[],
  now: Date,
  planId: string
): UsageState {
  const isFree = planId === "free";
  return {
    ...base,
    messages_used: isFree ? countMonthlyMessages(allEvents, now) : null,
    messages_quota: isFree ? FREE_QUOTA : null
  };
}

async function resolvePricingSnapshot(
  deps: AppDeps,
  modelId: string
): Promise<PricingSnapshot> {
  let snap = await deps.repositories.modelPricingSnapshots.getLatestByModelId(modelId);
  const hasZeroPrices =
    !snap ||
    (Number(snap.input_cost_per_1m) === 0 && Number(snap.output_cost_per_1m) === 0);

  if (hasZeroPrices) {
    const defaults = DEFAULT_PRICING_SNAPSHOTS[modelId];
    const seeded: PricingSnapshot = defaults
      ? { ...defaults, fetched_at: deps.now().toISOString() }
      : {
          id: `price_${modelId}`,
          provider: "nanogpt",
          model_id: modelId,
          input_cost_per_1m: 0.15,
          output_cost_per_1m: 0.60,
          reasoning_cost_per_1m: 0,
          effective_from: deps.now().toISOString(),
          effective_to: null,
          fetched_at: deps.now().toISOString()
        };
    await deps.repositories.modelPricingSnapshots.upsert(seeded);
    snap = seeded;
  }

  if (!snap) throw new Error(`No pricing snapshot available for model ${modelId}`);
  return snap;
}

const SUPPORTED_LANGS = new Set(["en", "zh-TW", "zh-CN", "ko", "ja"]);

function detectLanguageFromHeader(acceptLanguage: string | undefined): string {
  if (!acceptLanguage) return "en";
  const langs = acceptLanguage.split(",").map((l) => (l.split(";")[0] ?? "").trim().toLowerCase());
  for (const lang of langs) {
    if (lang.startsWith("zh-tw") || lang.startsWith("zh-hk") || lang.startsWith("zh-sg") || lang.startsWith("zh-mo")) return "zh-TW";
    if (lang.startsWith("zh-cn")) return "zh-CN";
    if (lang.startsWith("zh")) return "zh-TW";
    if (lang.startsWith("ko")) return "ko";
    if (lang.startsWith("ja")) return "ja";
    if (lang.startsWith("en")) return "en";
  }
  return "en";
}

function requireAuth(env: AppEnv, deps: AppDeps) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const header = req.header("Authorization");
    if (!header?.startsWith("Bearer ")) {
      res.status(401).json({ code: "unauthorized", message: "Missing bearer token" });
      return;
    }

    try {
      const token = header.replace("Bearer ", "");
      const claims = verifySessionToken(env, token);
      void Promise.resolve(deps.repositories.users.getById(claims.sub))
        .then((user) => {
          if (!user) {
            res.status(401).json({ code: "unauthorized", message: "Unknown user" });
            return;
          }

          req.currentUser = user;
          next();
        })
        .catch(() => {
          res.status(500).json({ code: "internal_error", message: "Failed to load user" });
        });
    } catch {
      res.status(401).json({ code: "unauthorized", message: "Invalid bearer token" });
    }
  };
}

export function createApp(input?: { env?: AppEnv; deps?: AppDeps }) {
  const env = input?.env ?? {
    NODE_ENV: process.env.NODE_ENV ?? "development",
    APP_BASE_URL: process.env.APP_BASE_URL ?? "http://localhost:3000",
    DATABASE_URL: process.env.DATABASE_URL,
    APP_JWT_SECRET: process.env.APP_JWT_SECRET ?? "dev-secret",
    APP_SESSION_TTL_SECONDS: Number(process.env.APP_SESSION_TTL_SECONDS ?? "3600"),
    DEFAULT_MODEL_ID: process.env.DEFAULT_MODEL_ID ?? "kimi-k2.5:cloud",
    DEFAULT_FALLBACK_MODEL_ID: process.env.DEFAULT_FALLBACK_MODEL_ID ?? "kimi-k2.5:cloud",
    DEFAULT_MONTHLY_COST_BUDGET_USD: Number(
      process.env.DEFAULT_MONTHLY_COST_BUDGET_USD ?? "10"
    ),
    SOFT_CAP_PERCENT: Number(process.env.SOFT_CAP_PERCENT ?? "60"),
    DOWNGRADE_CAP_PERCENT: Number(process.env.DOWNGRADE_CAP_PERCENT ?? "85"),
    HARD_CAP_PERCENT: Number(process.env.HARD_CAP_PERCENT ?? "100"),
    ADMIN_API_KEY: process.env.ADMIN_API_KEY ?? "admin-secret",
    REVENUECAT_WEBHOOK_SECRET: process.env.REVENUECAT_WEBHOOK_SECRET ?? "rc-secret",
    VERSION: process.env.VERSION ?? "dev"
  };
  const deps = input?.deps ?? createRuntimeDeps({ env });

  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({
      ok: true,
      db: "up",
      provider: "up",
      revenuecat: "up",
      version: env.VERSION
    });
  });

  app.post("/sessions", async (req, res) => {
    const parsed = sessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ code: "invalid_request", message: "Invalid session payload" });
      return;
    }

    let user = await deps.repositories.users.findByInstallId(parsed.data.install_id);
    if (!user) {
      const detectedLocale = detectLanguageFromHeader(req.header("accept-language"));
      await deps.repositories.users.upsert({
        id: crypto.randomUUID(),
        install_id: parsed.data.install_id,
        revenuecat_app_user_id: `rc_${parsed.data.install_id}`,
        apple_sub: null,
        status: "active",
        locale: detectedLocale,
        timezone: "Asia/Taipei",
        created_at: deps.now().toISOString(),
        deleted_at: null
      });
      user = await deps.repositories.users.findByInstallId(parsed.data.install_id);
    }
    if (!user) {
      res.status(500).json({ code: "internal_error", message: "Failed to create user" });
      return;
    }

    let entitlement = await deps.repositories.entitlements.getByUserId(user.id);
    if (!entitlement) {
      entitlement = {
        user_id: user.id,
        plan_id: "free",
        status: "active",
        will_renew: false,
        expires_at: "9999-12-31T23:59:59.000Z",
        grace_until: null,
        synced_at: deps.now().toISOString(),
        rc_event_id: null,
        cap_override: null
      };
      await deps.repositories.entitlements.upsert(entitlement);
    }

    const planId = entitlement.plan_id;
    const allEvents = await currentUsageEvents(deps, user.id);
    const baseUsageState = getUsageState(env, allEvents, deps.now().toISOString());
    const usageState = buildUsageState(baseUsageState, allEvents, deps.now(), planId);

    const accessToken = signSessionToken(env, {
      sub: user.id,
      install_id: user.install_id
    });

    const allowedModels = await getAllowedModels(env, deps, user.id, planId);
    const enabledModelIds = await getEnabledModelIds(deps, user.id, allowedModels);

    res.json({
      access_token: accessToken,
      user,
      entitlements: entitlement,
      allowed_models: allowedModels,
      enabled_model_ids: enabledModelIds,
      usage_state: usageState
    });
  });

  app.get("/models", requireAuth(env, deps), async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const entitlement = await deps.repositories.entitlements.getByUserId(user.id);
    const planId = entitlement?.plan_id ?? "free";
    res.json({
      default_model: env.DEFAULT_MODEL_ID,
      models: await getAllowedModels(env, deps, user.id, planId)
    });
  });

  app.get("/settings/models", requireAuth(env, deps), async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const entitlement = await deps.repositories.entitlements.getByUserId(user.id);
    const planId = entitlement?.plan_id ?? "free";
    const allowedIds = new Set(getModelsForPlan(deps, planId).map((m) => m.id));
    const prefs = await deps.repositories.userModelPrefs.findByUserId(user.id);
    const disabledMap = new Map(prefs.filter((p) => !p.enabled).map((p) => [p.model_id, true]));

    const catalog = deps.models.map((m) => ({
      id: m.id,
      label: m.label,
      description: m.description,
      group: m.group,
      min_plan: m.min_plan,
      availability: m.availability,
      allowed: allowedIds.has(m.id),
      enabled: allowedIds.has(m.id) && !disabledMap.has(m.id)
    }));

    res.json({ catalog });
  });

  app.put(
    "/settings/models/:modelId",
    requireAuth(env, deps),
    async (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const modelId = String(req.params["modelId"] ?? "");
      const body = req.body as { enabled?: unknown };

      if (typeof body.enabled !== "boolean") {
        res.status(400).json({ code: "invalid_request", message: "enabled must be a boolean" });
        return;
      }

      const model = deps.models.find((m) => m.id === modelId);
      if (!model) {
        res.status(404).json({ code: "not_found", message: "Model not found" });
        return;
      }

      await deps.repositories.userModelPrefs.upsert({
        user_id: user.id,
        model_id: modelId,
        enabled: body.enabled,
        updated_at: deps.now().toISOString()
      });

      res.json({ ok: true });
    }
  );

  app.get("/settings/language", requireAuth(env, deps), (req: AuthenticatedRequest, res) => {
    res.json({ lang: req.currentUser!.locale });
  });

  app.put(
    "/settings/language",
    requireAuth(env, deps),
    async (req: AuthenticatedRequest, res) => {
      const user = req.currentUser!;
      const body = req.body as { lang?: unknown };

      if (typeof body.lang !== "string" || !SUPPORTED_LANGS.has(body.lang)) {
        res.status(400).json({
          code: "invalid_request",
          message: `lang must be one of: ${[...SUPPORTED_LANGS].join(", ")}`
        });
        return;
      }

      await deps.repositories.users.updateLocale(user.id, body.lang);
      res.json({ ok: true });
    }
  );

  app.get("/usage/me", requireAuth(env, deps), async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const entitlement = await deps.repositories.entitlements.getByUserId(user.id);
    const planId = entitlement?.plan_id ?? "free";
    const allEvents = await currentUsageEvents(deps, user.id);
    const baseUsageState = getUsageState(env, allEvents, deps.now().toISOString());
    const usageState = buildUsageState(baseUsageState, allEvents, deps.now(), planId);
    res.json(usageState);
  });

  app.get(
    "/entitlements/me",
    requireAuth(env, deps),
    async (req: AuthenticatedRequest, res) => {
      const entitlement = await deps.repositories.entitlements.getByUserId(req.currentUser!.id);
      if (!entitlement) {
        res.status(404).json({ code: "not_found", message: "Entitlement not found" });
        return;
      }

      res.json(entitlement);
    }
  );

  app.post("/webhooks/revenuecat", async (req, res) => {
    if (req.header("X-RevenueCat-Signature") !== env.REVENUECAT_WEBHOOK_SECRET) {
      res.status(401).json({ code: "unauthorized", message: "Invalid webhook signature" });
      return;
    }

    await projectRevenueCatWebhook(deps, req.body, deps.now().toISOString());
    res.json({ received: true });
  });

  app.get("/admin/usage-summary", async (req, res) => {
    if (req.header("x-admin-api-key") !== env.ADMIN_API_KEY) {
      res.status(401).json({ code: "unauthorized", message: "Invalid admin api key" });
      return;
    }

    const users = await deps.repositories.users.list();
    const usageEvents = await deps.repositories.usageEvents.list();
    const capHits = users.filter((user) => {
      const events = usageEvents.filter((event) => event.user_id === user.id);
      const state = getUsageState(env, events, deps.now().toISOString());
      return state.cap_state !== "normal" && state.cap_state !== "soft_warning";
    }).length;

    res.json({
      dau: users.length,
      requests: usageEvents.length,
      cogs_usd: Number(
        usageEvents.reduce((sum, event) => sum + event.actual_cost_usd, 0).toFixed(2)
      ),
      cap_hits: capHits,
      top_models: [],
      errors: 0
    });
  });

  app.get("/admin/provider-balance", async (req, res) => {
    if (req.header("x-admin-api-key") !== env.ADMIN_API_KEY) {
      res.status(401).json({ code: "unauthorized", message: "Invalid admin api key" });
      return;
    }

    const [latestSnapshot, recentJobs, recentAttempts] = await Promise.all([
      deps.repositories.providerBalanceSnapshots.findLatest("nanogpt"),
      deps.repositories.providerTopupJobs.list(20),
      deps.repositories.providerTopupAttempts.listRecent(20)
    ]);

    const pendingJobs = recentJobs.filter((j) => j.status === "pending" || j.status === "processing");

    res.json({
      latest_snapshot: latestSnapshot,
      pending_jobs: pendingJobs,
      recent_jobs: recentJobs,
      recent_attempts: recentAttempts
    });
  });

  app.post("/admin/balance-check", async (req, res) => {
    if (req.header("x-admin-api-key") !== env.ADMIN_API_KEY) {
      res.status(401).json({ code: "unauthorized", message: "Invalid admin api key" });
      return;
    }

    try {
      const result = await checkAndMaybeTopUp(deps, "manual", { initiated_by: "admin" });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        code: "balance_check_failed",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  });

  app.post("/admin/topup/execute-pending", async (req, res) => {
    if (req.header("x-admin-api-key") !== env.ADMIN_API_KEY) {
      res.status(401).json({ code: "unauthorized", message: "Invalid admin api key" });
      return;
    }

    const pendingJob = await deps.repositories.providerTopupJobs.findPendingOrProcessing("nanogpt");
    if (!pendingJob || pendingJob.status !== "pending") {
      res.status(404).json({ code: "no_pending_job", message: "No pending top-up jobs for nanogpt" });
      return;
    }

    const executor = createDefaultExecutor();
    try {
      const { attempt, final_status } = await executeTopupJob(deps, pendingJob, executor);

      let env: Record<string, unknown> = {};
      try {
        env = JSON.parse(attempt.response_json ?? "{}") as Record<string, unknown>;
      } catch {
        // leave empty
      }

      const xno = (env.xno ?? null) as Record<string, unknown> | null;

      res.json({
        executor: {
          name: executor.name,
          endpoint: executor.endpointDescription
        },
        job: {
          id: pendingJob.id,
          provider: pendingJob.provider,
          amount_usd: pendingJob.amount_usd,
          trigger: pendingJob.trigger,
          status: final_status,
          completed_at: attempt.attempted_at,
          error_message: attempt.error_message
        },
        attempt: {
          id: attempt.id,
          executor: attempt.executor,
          status: attempt.status,
          error_code: env.error_code ?? null,
          error_message: attempt.error_message,
          endpoint_url: env.endpoint_url ?? null,
          http_status: env.http_status ?? null,
          tx_hash: env.tx_hash ?? null,
          note: env.note ?? null,
          attempted_at: attempt.attempted_at,
          ...(xno ? {
            xno: {
              deposit_address: xno.deposit_address ?? null,
              balance_before_raw: xno.balance_before_raw ?? null,
              balance_after_raw: xno.balance_after_raw ?? null,
              amount_raw_estimated: xno.amount_raw_estimated ?? null,
              sent_tx_hash: xno.sent_tx_hash ?? null,
              received_blocks: xno.received_blocks ?? [],
              failed_receivable_blocks: xno.failed_receivable_blocks ?? [],
              reconciliation_status: xno.reconciliation_status ?? null,
              reconciliation_note: xno.reconciliation_note ?? null
            }
          } : {})
        },
        final_status
      });
    } catch (err) {
      res.status(500).json({
        code: "execution_failed",
        message: err instanceof Error ? err.message : String(err)
      });
    }
  });

  app.post("/chat", requireAuth(env, deps), async (req: AuthenticatedRequest, res) => {
    const idempotencyKey = req.header("Idempotency-Key");
    if (!idempotencyKey) {
      res.status(400).json({ code: "invalid_request", message: "Missing Idempotency-Key" });
      return;
    }

    if (await deps.repositories.usageEvents.exists(idempotencyKey)) {
      res.status(409).json({ code: "duplicate_request", message: "Request already processed" });
      return;
    }

    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ code: "invalid_request", message: "Invalid chat payload" });
      return;
    }

    const user = req.currentUser!;
    const allEvents = await currentUsageEvents(deps, user.id);
    const baseUsageState = getUsageState(env, allEvents, deps.now().toISOString());

    if (baseUsageState.cap_state === "hard_stop") {
      res.status(403).json({
        code: "hard_cap_reached",
        message: "Monthly usage budget reached"
      });
      return;
    }

    const entitlement = await deps.repositories.entitlements.getByUserId(user.id);
    const planId = entitlement?.plan_id ?? "free";
    const isFree = planId === "free";

    if (isFree) {
      const monthCount = countMonthlyMessages(allEvents, deps.now());
      if (monthCount >= FREE_QUOTA) {
        res.status(403).json({
          code: "quota_exceeded",
          message: "已達本月免費額度（5 則訊息）"
        });
        return;
      }
    }

    const freeDefaultModel = "kimi-k2.5:cloud";
    const requestedModel = parsed.data.model_id ?? (isFree ? freeDefaultModel : env.DEFAULT_MODEL_ID);
    const modelId =
      baseUsageState.cap_state === "downgraded"
        ? env.DEFAULT_FALLBACK_MODEL_ID
        : requestedModel;

    const allowedForUser = getModelsForPlan(deps, planId).map((m) => m.id);
    if (!allowedForUser.includes(modelId)) {
      res.status(403).json({
        code: "model_not_allowed",
        message: isFree
          ? "免費方案僅支援 Kimi K2.5 模型"
          : "此模型不在您的方案內"
      });
      return;
    }

    const userPrefs = await deps.repositories.userModelPrefs.findByUserId(user.id);
    const disabledByUser = userPrefs.find((p) => p.model_id === modelId && !p.enabled);
    if (disabledByUser) {
      res.status(403).json({
        code: "model_not_enabled",
        message: "此模型已停用，請至設定啟用後再試"
      });
      return;
    }

    const conversationId = parsed.data.conversation_id ?? crypto.randomUUID();

    await deps.repositories.conversations.upsert({
      id: conversationId,
      user_id: user.id,
      title: parsed.data.messages[0]?.content?.slice(0, 60) ?? "New conversation",
      default_model_id: modelId,
      last_message_at: deps.now().toISOString(),
      deleted_at: null
    });

    const mode = parsed.data.mode;
    const userMessages = parsed.data.messages;

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    if (mode === "brainstorm") {
      const heartbeat = setInterval(() => {
        res.write("event: heartbeat\ndata: {}\n\n");
      }, 8000);

      let orchResult: Awaited<ReturnType<typeof runBrainstormOrchestration>>;
      try {
        orchResult = await Promise.race([
          runBrainstormOrchestration(
            deps.provider,
            modelId,
            userMessages,
            (agent, status, summary) => {
              res.write(
                `event: agent_progress\ndata: ${JSON.stringify({ agent, status, summary })}\n\n`
              );
            }
          ),
          new Promise<never>((_, reject) =>
            setTimeout(
              () => reject(new Error("brainstorm_timeout")),
              BRAINSTORM_ORCHESTRATION_TIMEOUT_MS
            )
          )
        ]);
      } catch (err) {
        clearInterval(heartbeat);
        const isTimeout = err instanceof Error && err.message === "brainstorm_timeout";
        res.write(
          `event: error\ndata: ${JSON.stringify({
            code: isTimeout ? "brainstorm_timeout" : "provider_error",
            message: isTimeout
              ? "腦力激盪逾時，請重試"
              : err instanceof Error
                ? err.message
                : "未知錯誤"
          })}\n\n`
        );
        res.end();
        return;
      }

      clearInterval(heartbeat);

      res.write(
        `event: brainstorm_result\ndata: ${JSON.stringify({
          agents: orchResult.agents,
          synthesis: orchResult.synthesis,
          next_actions: orchResult.next_actions
        })}\n\n`
      );

      const pricingSnapshot = await resolvePricingSnapshot(deps, modelId);
      const hasProviderCost = orchResult.totalActualCostUsd > 0;
      const estimatedCostUsd = hasProviderCost
        ? orchResult.totalEstimatedCostUsd
        : computeUsdCost(orchResult.totalPromptTokens, orchResult.totalCompletionTokens, pricingSnapshot);
      const actualCostUsd = hasProviderCost ? orchResult.totalActualCostUsd : estimatedCostUsd;

      await deps.repositories.usageEvents.upsert({
        request_id: idempotencyKey,
        user_id: user.id,
        conversation_id: conversationId,
        model_id: modelId,
        status: "success",
        prompt_tokens: orchResult.totalPromptTokens,
        completion_tokens: orchResult.totalCompletionTokens,
        estimated_cost_usd: estimatedCostUsd,
        actual_cost_usd: actualCostUsd,
        cap_state: baseUsageState.cap_state,
        error_code: null,
        created_at: deps.now().toISOString()
      });

      await deps.repositories.costLedger.insert({
        usage_event_id: idempotencyKey,
        pricing_snapshot_id: pricingSnapshot.id,
        cogs_usd: actualCostUsd,
        billable: true,
        reason: hasProviderCost ? "brainstorm_orchestration" : "brainstorm_orchestration_token_estimate",
        currency: "USD",
        created_at: deps.now().toISOString()
      });

      await deps.repositories.messages.insert({
        id: crypto.randomUUID(),
        conversation_id: conversationId,
        user_id: user.id,
        role: "assistant",
        content: orchResult.synthesis,
        model_id: modelId,
        request_id: idempotencyKey,
        prompt_tokens: orchResult.totalPromptTokens,
        completion_tokens: orchResult.totalCompletionTokens,
        created_at: deps.now().toISOString(),
        deleted_at: null
      });

      res.write(
        `event: usage\ndata: ${JSON.stringify({
          actual_cost_usd: actualCostUsd,
          estimated_cost_usd: estimatedCostUsd,
          model_id: modelId,
          conversation_id: conversationId
        })}\n\n`
      );
      res.write(
        `event: done\ndata: ${JSON.stringify({ request_id: idempotencyKey, conversation_id: conversationId })}\n\n`
      );
      res.end();
      return;
    }

    let providerResult: Awaited<ReturnType<typeof deps.provider.streamChat>>;
    try {
      providerResult = await deps.provider.streamChat({
        modelId,
        messages: userMessages,
        onChunk: (chunk) => {
          res.write(`event: delta\ndata: ${JSON.stringify({ content: chunk })}\n\n`);
        }
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown provider error";
      res.write(`event: error\ndata: ${JSON.stringify({ code: "provider_error", message })}\n\n`);
      res.end();
      return;
    }

    const pricingSnapshot = await resolvePricingSnapshot(deps, modelId);

    const hasProviderCost = providerResult.actualCostUsd > 0;
    const estimatedCostUsd = hasProviderCost
      ? providerResult.estimatedCostUsd
      : computeUsdCost(providerResult.promptTokens, providerResult.completionTokens, pricingSnapshot);
    const actualCostUsd = hasProviderCost ? providerResult.actualCostUsd : estimatedCostUsd;

    await deps.repositories.usageEvents.upsert({
      request_id: idempotencyKey,
      user_id: user.id,
      conversation_id: conversationId,
      model_id: modelId,
      status: "success",
      prompt_tokens: providerResult.promptTokens,
      completion_tokens: providerResult.completionTokens,
      estimated_cost_usd: estimatedCostUsd,
      actual_cost_usd: actualCostUsd,
      cap_state: baseUsageState.cap_state,
      error_code: null,
      created_at: deps.now().toISOString()
    });

    await deps.repositories.costLedger.insert({
      usage_event_id: idempotencyKey,
      pricing_snapshot_id: pricingSnapshot.id,
      cogs_usd: actualCostUsd,
      billable: true,
      reason: hasProviderCost ? "chat_completion" : "chat_completion_token_estimate",
      currency: "USD",
      created_at: deps.now().toISOString()
    });

    await deps.repositories.messages.insert({
      id: crypto.randomUUID(),
      conversation_id: conversationId,
      user_id: user.id,
      role: "assistant",
      content: providerResult.content,
      model_id: modelId,
      request_id: idempotencyKey,
      prompt_tokens: providerResult.promptTokens,
      completion_tokens: providerResult.completionTokens,
      created_at: deps.now().toISOString(),
      deleted_at: null
    });

    res.write(
      `event: usage\ndata: ${JSON.stringify({
        actual_cost_usd: actualCostUsd,
        estimated_cost_usd: estimatedCostUsd,
        model_id: modelId,
        conversation_id: conversationId
      })}\n\n`
    );
    res.write(`event: done\ndata: ${JSON.stringify({ request_id: idempotencyKey, conversation_id: conversationId })}\n\n`);
    res.end();
  });

  app.post("/brainstorm", requireAuth(env, deps), async (req: AuthenticatedRequest, res) => {
    const idempotencyKey = req.header("Idempotency-Key");
    if (!idempotencyKey) {
      res.status(400).json({ code: "invalid_request", message: "Missing Idempotency-Key" });
      return;
    }

    if (await deps.repositories.usageEvents.exists(idempotencyKey)) {
      res.status(409).json({ code: "duplicate_request", message: "Request already processed" });
      return;
    }

    const parsed = brainstormSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ code: "invalid_request", message: "Invalid brainstorm payload" });
      return;
    }

    const user = req.currentUser!;
    const usageState = getUsageState(
      env,
      await currentUsageEvents(deps, user.id),
      deps.now().toISOString()
    );

    if (usageState.cap_state === "hard_stop") {
      res.status(403).json({ code: "hard_cap_reached", message: "Monthly usage budget reached" });
      return;
    }

    const modelId =
      usageState.cap_state === "downgraded"
        ? env.DEFAULT_FALLBACK_MODEL_ID
        : env.DEFAULT_MODEL_ID;

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const heartbeatInterval = setInterval(() => {
      res.write(`event: heartbeat\ndata: {}\n\n`);
    }, 2000);

    try {
      const messages = buildBrainstormMessages(parsed.data);
      const providerResult = await deps.provider.streamChat({ modelId, messages });

      clearInterval(heartbeatInterval);

      let sections: BrainstormSections;
      try {
        sections = parseBrainstormResponse(providerResult.content);
      } catch {
        res.write(
          `event: error\ndata: ${JSON.stringify({ code: "parse_error", message: "Failed to parse structured output from model" })}\n\n`
        );
        res.end();
        return;
      }

      const pricingSnapshot = await resolvePricingSnapshot(deps, modelId);

      const hasProviderCost = providerResult.actualCostUsd > 0;
      const estimatedCostUsd = hasProviderCost
        ? providerResult.estimatedCostUsd
        : computeUsdCost(providerResult.promptTokens, providerResult.completionTokens, pricingSnapshot);
      const actualCostUsd = hasProviderCost ? providerResult.actualCostUsd : estimatedCostUsd;

      await deps.repositories.usageEvents.upsert({
        request_id: idempotencyKey,
        user_id: user.id,
        conversation_id: null,
        model_id: modelId,
        status: "success",
        prompt_tokens: providerResult.promptTokens,
        completion_tokens: providerResult.completionTokens,
        estimated_cost_usd: estimatedCostUsd,
        actual_cost_usd: actualCostUsd,
        cap_state: usageState.cap_state,
        error_code: null,
        created_at: deps.now().toISOString()
      });

      await deps.repositories.costLedger.insert({
        usage_event_id: idempotencyKey,
        pricing_snapshot_id: pricingSnapshot.id,
        cogs_usd: actualCostUsd,
        billable: true,
        reason: hasProviderCost ? "brainstorm_completion" : "brainstorm_completion_token_estimate",
        currency: "USD",
        created_at: deps.now().toISOString()
      });

      res.write(
        `event: result\ndata: ${JSON.stringify({
          sections,
          model_id: modelId,
          actual_cost_usd: actualCostUsd,
          estimated_cost_usd: estimatedCostUsd
        })}\n\n`
      );
      res.write(`event: done\ndata: ${JSON.stringify({ request_id: idempotencyKey })}\n\n`);
      res.end();
    } catch (err) {
      clearInterval(heartbeatInterval);
      const message = err instanceof Error ? err.message : "Unknown error";
      res.write(
        `event: error\ndata: ${JSON.stringify({ code: "provider_error", message })}\n\n`
      );
      res.end();
    }
  });

  if (fs.existsSync(WEB_DIST)) {
    app.use(express.static(WEB_DIST));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(WEB_DIST, "index.html"));
    });
  }

  return app;
}
