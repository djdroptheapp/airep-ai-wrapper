import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { projectRevenueCatWebhook } from "./services/billing.js";
import { signSessionToken, verifySessionToken } from "./services/auth.js";
import { getUsageState } from "./services/cost-control.js";
import { createRuntimeDeps } from "./runtime.js";
import { DEFAULT_PRICING_SNAPSHOTS, computeUsdCost } from "./config/pricing.js";
import {
  buildBrainstormMessages,
  parseBrainstormResponse,
  type BrainstormSections
} from "./services/brainstorm.js";
import type {
  AppDeps,
  AppEnv,
  Conversation,
  Entitlement,
  Message,
  PricingSnapshot,
  UsageEvent,
  User
} from "./types.js";

const WEB_DIST =
  process.env.WEB_DIST_PATH ?? path.resolve(process.cwd(), "../web/dist");

const sessionSchema = z.object({
  install_id: z.string().min(1),
  platform: z.enum(["android", "ios", "web"]),
  app_version: z.string().min(1)
});

const chatSchema = z.object({
  conversation_id: z.string().optional(),
  model_id: z.string().optional(),
  stream: z.boolean(),
  messages: z.array(
    z.object({
      role: z.string().min(1),
      content: z.string().min(1)
    })
  )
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

async function getAllowedModels(env: AppEnv, deps: AppDeps, userId: string) {
  const usageState = getUsageState(
    env,
    await currentUsageEvents(deps, userId),
    deps.now().toISOString()
  );

  if (usageState.cap_state === "downgraded" || usageState.cap_state === "hard_stop") {
    return deps.models.filter((model) => model.id === env.DEFAULT_FALLBACK_MODEL_ID);
  }

  return deps.models.filter((model) => model.availability === "active");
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
    DEFAULT_MODEL_ID: process.env.DEFAULT_MODEL_ID ?? "nano-basic",
    DEFAULT_FALLBACK_MODEL_ID: process.env.DEFAULT_FALLBACK_MODEL_ID ?? "nano-basic",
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
      await deps.repositories.users.upsert({
        id: crypto.randomUUID(),
        install_id: parsed.data.install_id,
        revenuecat_app_user_id: `rc_${parsed.data.install_id}`,
        apple_sub: null,
        status: "active",
        locale: "zh-TW",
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
        plan_id: "pro_monthly",
        status: "active",
        will_renew: true,
        expires_at: new Date(deps.now().getTime() + 30 * 86400000).toISOString(),
        grace_until: null,
        synced_at: deps.now().toISOString(),
        rc_event_id: null,
        cap_override: null
      };
      await deps.repositories.entitlements.upsert(entitlement);
    }

    const usageState = getUsageState(
      env,
      await currentUsageEvents(deps, user.id),
      deps.now().toISOString()
    );
    const accessToken = signSessionToken(env, {
      sub: user.id,
      install_id: user.install_id
    });

    res.json({
      access_token: accessToken,
      user,
      entitlements: entitlement,
      allowed_models: await getAllowedModels(env, deps, user.id),
      usage_state: usageState
    });
  });

  app.get("/models", requireAuth(env, deps), async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    res.json({
      default_model: env.DEFAULT_MODEL_ID,
      models: await getAllowedModels(env, deps, user.id)
    });
  });

  app.get("/usage/me", requireAuth(env, deps), async (req: AuthenticatedRequest, res) => {
    const usageState = getUsageState(
      env,
      await currentUsageEvents(deps, req.currentUser!.id),
      deps.now().toISOString()
    );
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
    const usageState = getUsageState(
      env,
      await currentUsageEvents(deps, user.id),
      deps.now().toISOString()
    );
    if (usageState.cap_state === "hard_stop") {
      res.status(403).json({
        code: "hard_cap_reached",
        message: "Monthly usage budget reached"
      });
      return;
    }

    const requestedModel = parsed.data.model_id ?? env.DEFAULT_MODEL_ID;
    const modelId =
      usageState.cap_state === "downgraded" ? env.DEFAULT_FALLBACK_MODEL_ID : requestedModel;
    const conversationId = parsed.data.conversation_id ?? crypto.randomUUID();
    if (!deps.store.conversations.has(conversationId)) {
      const conversation: Conversation = {
        id: conversationId,
        user_id: user.id,
        title: "New conversation",
        default_model_id: modelId,
        last_message_at: deps.now().toISOString(),
        deleted_at: null
      };
      await deps.repositories.conversations.upsert(conversation);
    }

    const providerResult = await deps.provider.streamChat({
      modelId,
      messages: parsed.data.messages
    });

    // Resolve pricing snapshot — seed defaults if missing or all-zero
    let pricingSnapshot = await deps.repositories.modelPricingSnapshots.getLatestByModelId(modelId);
    const hasZeroPrices =
      !pricingSnapshot ||
      (Number(pricingSnapshot.input_cost_per_1m) === 0 &&
        Number(pricingSnapshot.output_cost_per_1m) === 0);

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
      pricingSnapshot = seeded;
    }

    if (!pricingSnapshot) {
      throw new Error(`No pricing snapshot available for model ${modelId}`);
    }

    // NanoGPT bills in XNO — cost fields are always 0 in USD.
    // Fall back to token-based USD estimation using the pricing snapshot.
    const providerCostUsd = providerResult.actualCostUsd;
    const hasProviderCost = providerCostUsd > 0;
    const estimatedCostUsd = hasProviderCost
      ? providerResult.estimatedCostUsd
      : computeUsdCost(providerResult.promptTokens, providerResult.completionTokens, pricingSnapshot);
    const actualCostUsd = hasProviderCost ? providerCostUsd : estimatedCostUsd;

    const usageEvent: UsageEvent = {
      request_id: idempotencyKey,
      user_id: user.id,
      conversation_id: conversationId,
      model_id: modelId,
      status: "success",
      prompt_tokens: providerResult.promptTokens,
      completion_tokens: providerResult.completionTokens,
      estimated_cost_usd: estimatedCostUsd,
      actual_cost_usd: actualCostUsd,
      cap_state: usageState.cap_state,
      error_code: null,
      created_at: deps.now().toISOString()
    };
    await deps.repositories.usageEvents.upsert(usageEvent);

    await deps.repositories.costLedger.insert({
      usage_event_id: idempotencyKey,
      pricing_snapshot_id: pricingSnapshot.id,
      cogs_usd: actualCostUsd,
      billable: true,
      reason: hasProviderCost ? "chat_completion" : "chat_completion_token_estimate",
      currency: "USD",
      created_at: deps.now().toISOString()
    });

    for (const message of parsed.data.messages) {
      const userMessage: Message = {
        id: crypto.randomUUID(),
        conversation_id: conversationId,
        user_id: user.id,
        role: message.role === "assistant" ? "assistant" : "user",
        content: message.content,
        model_id: modelId,
        request_id: idempotencyKey,
        prompt_tokens: 0,
        completion_tokens: 0,
        created_at: deps.now().toISOString(),
        deleted_at: null
      };
      deps.store.messages.push(userMessage);
    }
    deps.store.messages.push({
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

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.write(`event: delta\n`);
    res.write(`data: ${JSON.stringify({ content: providerResult.content })}\n\n`);
    res.write(`event: usage\n`);
    res.write(
      `data: ${JSON.stringify({
        actual_cost_usd: actualCostUsd,
        estimated_cost_usd: estimatedCostUsd,
        model_id: modelId
      })}\n\n`
    );
    res.write(`event: done\n`);
    res.write(`data: ${JSON.stringify({ request_id: idempotencyKey })}\n\n`);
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

      let pricingSnapshot = await deps.repositories.modelPricingSnapshots.getLatestByModelId(modelId);
      const hasZeroPrices =
        !pricingSnapshot ||
        (Number(pricingSnapshot.input_cost_per_1m) === 0 &&
          Number(pricingSnapshot.output_cost_per_1m) === 0);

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
        pricingSnapshot = seeded;
      }

      if (!pricingSnapshot) {
        throw new Error(`No pricing snapshot available for model ${modelId}`);
      }

      const providerCostUsd = providerResult.actualCostUsd;
      const hasProviderCost = providerCostUsd > 0;
      const estimatedCostUsd = hasProviderCost
        ? providerResult.estimatedCostUsd
        : computeUsdCost(providerResult.promptTokens, providerResult.completionTokens, pricingSnapshot);
      const actualCostUsd = hasProviderCost ? providerCostUsd : estimatedCostUsd;

      const usageEvent: UsageEvent = {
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
      };
      await deps.repositories.usageEvents.upsert(usageEvent);

      await deps.repositories.costLedger.insert({
        usage_event_id: idempotencyKey,
        pricing_snapshot_id: pricingSnapshot.id,
        cogs_usd: actualCostUsd,
        billable: true,
        reason: hasProviderCost
          ? "brainstorm_completion"
          : "brainstorm_completion_token_estimate",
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
