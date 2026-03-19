import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createInMemoryDeps, createTestEnv } from "../src/test-support/factories.js";
describe("wrapper api", () => {
    it("returns a minimal health payload", async () => {
        const app = createApp({
            env: createTestEnv(),
            deps: createInMemoryDeps()
        });
        const response = await request(app).get("/health");
        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            ok: true,
            db: "up",
            provider: "up",
            revenuecat: "up",
            version: "test"
        });
    });
    it("creates a session and returns allowed models plus usage state", async () => {
        const app = createApp({
            env: createTestEnv(),
            deps: createInMemoryDeps()
        });
        const response = await request(app).post("/sessions").send({
            install_id: "install-1",
            platform: "android",
            app_version: "0.1.0"
        });
        expect(response.status).toBe(200);
        expect(response.body.user.install_id).toBe("install-1");
        expect(response.body.entitlements.plan_id).toBe("pro_monthly");
        expect(response.body.allowed_models).toEqual([
            {
                availability: "active",
                id: "nano-basic",
                label: "Nano Basic",
                supports_stream: true,
                tier: "default"
            },
            {
                availability: "active",
                id: "nano-plus",
                label: "Nano Plus",
                supports_stream: true,
                tier: "premium"
            }
        ]);
        expect(response.body.usage_state.cap_state).toBe("normal");
        expect(response.body.access_token).toEqual(expect.any(String));
    });
    it("returns only models allowed by cap state", async () => {
        const deps = createInMemoryDeps();
        const session = deps.bootstrapUser({
            installId: "install-cap",
            status: "active",
            costUsd: 9.2
        });
        const app = createApp({
            env: createTestEnv(),
            deps
        });
        const response = await request(app)
            .get("/models")
            .set("Authorization", `Bearer ${session.accessToken}`);
        expect(response.status).toBe(200);
        expect(response.body.default_model).toBe("nano-basic");
        expect(response.body.models).toEqual([
            {
                availability: "active",
                id: "nano-basic",
                label: "Nano Basic",
                supports_stream: true,
                tier: "default"
            }
        ]);
    });
    it("returns usage state with downgrade cap when budget threshold is crossed", async () => {
        const deps = createInMemoryDeps();
        const session = deps.bootstrapUser({
            installId: "install-usage",
            status: "active",
            costUsd: 8.6
        });
        const app = createApp({
            env: createTestEnv(),
            deps
        });
        const response = await request(app)
            .get("/usage/me")
            .set("Authorization", `Bearer ${session.accessToken}`);
        expect(response.status).toBe(200);
        expect(response.body.cap_state).toBe("downgraded");
        expect(response.body.usage_percent).toBe(86);
        expect(response.body.estimated_cost_usd).toBe(8.6);
    });
    it("returns entitlement snapshot for the active user", async () => {
        const deps = createInMemoryDeps();
        const session = deps.bootstrapUser({
            installId: "install-entitlement",
            status: "active"
        });
        const app = createApp({
            env: createTestEnv(),
            deps
        });
        const response = await request(app)
            .get("/entitlements/me")
            .set("Authorization", `Bearer ${session.accessToken}`);
        expect(response.status).toBe(200);
        expect(response.body.plan_id).toBe("pro_monthly");
        expect(response.body.status).toBe("active");
        expect(response.body.will_renew).toBe(true);
    });
    it("projects revenuecat webhook idempotently", async () => {
        const deps = createInMemoryDeps();
        const session = deps.bootstrapUser({
            installId: "install-rc",
            status: "inactive"
        });
        const app = createApp({
            env: createTestEnv(),
            deps
        });
        const payload = {
            event: {
                id: "evt_1",
                app_user_id: session.user.revenuecat_app_user_id,
                type: "RENEWAL",
                environment: "PRODUCTION",
                will_renew: true,
                expiration_at_ms: 1893456000000
            }
        };
        const first = await request(app)
            .post("/webhooks/revenuecat")
            .set("X-RevenueCat-Signature", createTestEnv().REVENUECAT_WEBHOOK_SECRET)
            .send(payload);
        const second = await request(app)
            .post("/webhooks/revenuecat")
            .set("X-RevenueCat-Signature", createTestEnv().REVENUECAT_WEBHOOK_SECRET)
            .send(payload);
        expect(first.status).toBe(200);
        expect(second.status).toBe(200);
        expect(deps.store.revenuecatEvents.size).toBe(1);
        expect(deps.store.entitlements.get(session.user.id)?.status).toBe("active");
    });
    it("returns admin usage summary when authorized", async () => {
        const deps = createInMemoryDeps();
        deps.bootstrapUser({
            installId: "install-admin-1",
            status: "active",
            costUsd: 1.2,
            requestCount: 2
        });
        deps.bootstrapUser({
            installId: "install-admin-2",
            status: "active",
            costUsd: 8.8,
            requestCount: 3
        });
        const app = createApp({
            env: createTestEnv(),
            deps
        });
        const response = await request(app)
            .get("/admin/usage-summary")
            .set("x-admin-api-key", createTestEnv().ADMIN_API_KEY);
        expect(response.status).toBe(200);
        expect(response.body.dau).toBe(2);
        expect(response.body.requests).toBe(5);
        expect(response.body.cogs_usd).toBe(10);
        expect(response.body.cap_hits).toBe(1);
    });
    it("streams chat, records usage, and returns cost info", async () => {
        const deps = createInMemoryDeps();
        const session = deps.bootstrapUser({
            installId: "install-chat",
            status: "active"
        });
        const app = createApp({
            env: createTestEnv(),
            deps
        });
        const response = await request(app)
            .post("/chat")
            .set("Authorization", `Bearer ${session.accessToken}`)
            .set("Idempotency-Key", "idem-1")
            .send({
            model_id: "nano-plus",
            stream: true,
            messages: [{ role: "user", content: "hello" }]
        });
        expect(response.status).toBe(200);
        expect(response.headers["content-type"]).toContain("text/event-stream");
        expect(response.text).toContain("event: delta");
        expect(response.text).toContain("hello from nano-plus");
        expect(response.text).toContain("event: usage");
        expect(response.text).toContain("\"actual_cost_usd\":0.15");
        expect(response.text).toContain("event: done");
        expect(deps.store.usageEvents.size).toBe(1);
        expect(deps.store.costLedger.length).toBe(1);
    });
    it("blocks chat when the user has reached the hard cap", async () => {
        const deps = createInMemoryDeps();
        const session = deps.bootstrapUser({
            installId: "install-hardcap",
            status: "active",
            costUsd: 10
        });
        const app = createApp({
            env: createTestEnv(),
            deps
        });
        const response = await request(app)
            .post("/chat")
            .set("Authorization", `Bearer ${session.accessToken}`)
            .set("Idempotency-Key", "idem-2")
            .send({
            model_id: "nano-plus",
            stream: true,
            messages: [{ role: "user", content: "hello" }]
        });
        expect(response.status).toBe(403);
        expect(response.body).toEqual({
            code: "hard_cap_reached",
            message: "Monthly usage budget reached"
        });
    });
});
//# sourceMappingURL=app.test.js.map