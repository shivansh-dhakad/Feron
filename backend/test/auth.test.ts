import {
  ApiErrorSchema,
  AuthResponseSchema,
  MessageResponseSchema,
  RegisterResponseSchema,
  SessionListResponseSchema,
} from "@maintiq/contracts";
import { randomUUID } from "node:crypto";
import pino from "pino";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { MemoryMailer } from "../src/modules/auth/mailer.js";
import { InMemoryRateLimiter } from "../src/modules/auth/rate-limiter.js";
import { NoopSessionCache } from "../src/modules/auth/session-cache.js";
import { InMemoryAuthRepository } from "./helpers/in-memory-auth-repo.js";

function makeTestHarness(opts?: {
  nodeEnv?: "development" | "test" | "production";
  sessionTtlSeconds?: number;
  sessionRenewThresholdSeconds?: number;
  sessionMaxLifetimeSeconds?: number;
  rateLimitMaxAttempts?: number;
}) {
  let currentNow = new Date();
  const env = loadEnv({
    NODE_ENV: opts?.nodeEnv ?? "test",
    DATABASE_URL: "postgresql://u:p@localhost:5432/db",
    REDIS_URL: "redis://localhost:6379",
    QDRANT_URL: "http://localhost:6333",
    INTELLIGENCE_URL: "http://localhost:8000",
    SESSION_TTL_SECONDS: String(opts?.sessionTtlSeconds ?? 3600),
    SESSION_RENEW_THRESHOLD_SECONDS: String(opts?.sessionRenewThresholdSeconds ?? 600),
    SESSION_MAX_LIFETIME_SECONDS: String(opts?.sessionMaxLifetimeSeconds ?? 7200),
    AUTH_RATE_LIMIT_MAX_ATTEMPTS: String(opts?.rateLimitMaxAttempts ?? 10),
    AUTH_RATE_LIMIT_WINDOW_MS: "60000",
  });
  const repo = new InMemoryAuthRepository();
  const mailer = new MemoryMailer();
  const rateLimiter = new InMemoryRateLimiter();
  const app = createApp({
    env,
    logger: pino({ level: "silent" }),
    probes: [],
    auth: {
      repo,
      rateLimiter,
      sessionCache: new NoopSessionCache(),
      mailer,
      now: () => currentNow,
    },
  });

  return {
    app,
    repo,
    mailer,
    advanceTimeMs: (ms: number) => {
      currentNow = new Date(currentNow.getTime() + ms);
    },
  };
}

function seedDemoAdmin(repo: InMemoryAuthRepository, organizationSlug = "maintiq-demo-organization"): void {
  const now = new Date();
  const organizationId = randomUUID();
  const userId = randomUUID();
  const organization = {
    id: organizationId,
    name: "MaintIQ Demo Organization",
    slug: organizationSlug,
    createdAt: now,
    updatedAt: now,
  };
  const user = {
    id: userId,
    email: "admin@maintiq.test",
    fullName: "Demo Administrator",
    passwordHash: "not-used-by-demo-login",
    emailVerifiedAt: now,
    failedLoginCount: 0,
    lockedUntil: null,
    createdAt: now,
    updatedAt: now,
  };
  const membership = {
    id: randomUUID(),
    organizationId,
    userId,
    role: "ADMIN" as const,
    createdAt: now,
    updatedAt: now,
    organization,
  };
  repo.orgs.set(organization.id, organization);
  repo.users.set(user.id, user);
  repo.memberships.set(membership.id, membership);
}

async function getCsrf(agent: request.Agent) {
  const res = await agent.get("/api/v1/auth/csrf");
  expect(res.status).toBe(200);
  return res.body.data.csrfToken as string;
}

async function registerAndVerify(
  app: ReturnType<typeof createApp>,
  mailer: MemoryMailer,
  email: string,
  password = "StrongPassword1!",
  organizationName = "Acme Plant",
) {
  const agent = request.agent(app);
  const csrf = await getCsrf(agent);

  const regRes = await agent
    .post("/api/v1/auth/register")
    .set("x-csrf-token", csrf)
    .send({
      email,
      password,
      fullName: "Alice Engineer",
      organizationName,
    });
  expect(regRes.status).toBe(201);
  RegisterResponseSchema.parse(regRes.body);

  const sent = [...mailer.sent].reverse().find((m) => m.to === email && m.kind === "verification");
  expect(sent).toBeDefined();

  const verifyRes = await agent
    .post("/api/v1/auth/verify-email")
    .set("x-csrf-token", csrf)
    .send({ token: sent!.token });
  expect(verifyRes.status).toBe(200);
  MessageResponseSchema.parse(verifyRes.body);

  return { agent, csrf, regData: regRes.body.data };
}

describe("Authentication and session lifecycle", () => {
  it("creates a CSRF-protected session for a seeded local demo role", async () => {
    const { app, repo } = makeTestHarness({ nodeEnv: "development" });
    seedDemoAdmin(repo);
    const agent = request.agent(app);
    const csrf = await getCsrf(agent);

    const missingCsrf = await agent.post("/api/v1/auth/demo-login").send({ account: "admin" });
    expect(missingCsrf.status).toBe(403);

    const login = await agent
      .post("/api/v1/auth/demo-login")
      .set("x-csrf-token", csrf)
      .send({ account: "admin" });

    expect(login.status).toBe(200);
    const parsed = AuthResponseSchema.parse(login.body);
    expect(parsed.data.user.email).toBe("admin@maintiq.test");
    expect(parsed.data.activeOrganization.role).toBe("ADMIN");
    expect(login.headers["set-cookie"]).toEqual(
      expect.arrayContaining([expect.stringContaining("maintiq_session=")]),
    );
    expect(repo.auditLogs.some((entry) => entry.action === "auth.demo_login" && entry.outcome === "success")).toBe(true);
  });

  it("keeps the passwordless demo route unavailable outside development", async () => {
    const { app } = makeTestHarness();
    const response = await request(app)
      .post("/api/v1/auth/demo-login")
      .send({ account: "admin" });

    expect(response.status).toBe(404);
  });

  it("refuses direct demo login for an account outside the demo organization", async () => {
    const { app, repo } = makeTestHarness({ nodeEnv: "development" });
    seedDemoAdmin(repo, "unrelated-organization");
    const agent = request.agent(app);
    const csrf = await getCsrf(agent);
    const response = await agent
      .post("/api/v1/auth/demo-login")
      .set("x-csrf-token", csrf)
      .send({ account: "admin" });

    expect(response.status).toBe(401);
    expect(repo.sessions.size).toBe(0);
  });

  it("enforces CSRF protection on state-changing auth routes", async () => {
    const { app } = makeTestHarness();
    const res = await request(app).post("/api/v1/auth/login").send({
      email: "user@example.com",
      password: "StrongPassword1!",
    });
    expect(res.status).toBe(403);
    expect(ApiErrorSchema.parse(res.body).error.code).toBe("FORBIDDEN");
  });

  it("enforces password policy and duplicate email rejection during registration", async () => {
    const { app, mailer } = makeTestHarness();
    const agent = request.agent(app);
    const csrf = await getCsrf(agent);

    const weakRes = await agent
      .post("/api/v1/auth/register")
      .set("x-csrf-token", csrf)
      .send({
        email: "weak@example.com",
        password: "short",
        fullName: "Weak User",
        organizationName: "Plant A",
      });
    expect(weakRes.status).toBe(400);

    const emailInPw = await agent
      .post("/api/v1/auth/register")
      .set("x-csrf-token", csrf)
      .send({
        email: "alice@example.com",
        password: "AliceStrongPassword1!",
        fullName: "Alice",
        organizationName: "Plant A",
      });
    expect(emailInPw.status).toBe(400);

    await registerAndVerify(app, mailer, "alice@example.com");

    const dupRes = await agent
      .post("/api/v1/auth/register")
      .set("x-csrf-token", csrf)
      .send({
        email: "alice@example.com",
        password: "StrongPassword1!",
        fullName: "Alice Duplicate",
        organizationName: "Plant B",
      });
    expect(dupRes.status).toBe(409);
    expect(ApiErrorSchema.parse(dupRes.body).error.code).toBe("CONFLICT");
  });

  it("blocks login until email is verified, then sets HTTP-only session cookie on verified login", async () => {
    const { app, mailer } = makeTestHarness();
    const agent = request.agent(app);
    const csrf = await getCsrf(agent);

    const regRes = await agent
      .post("/api/v1/auth/register")
      .set("x-csrf-token", csrf)
      .send({
        email: "unverified@example.com",
        password: "StrongPassword1!",
        fullName: "Bob Technician",
        organizationName: "Plant North",
      });
    expect(regRes.status).toBe(201);

    const unverifiedLogin = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", csrf)
      .send({ email: "unverified@example.com", password: "StrongPassword1!" });
    expect(unverifiedLogin.status).toBe(403);
    expect(ApiErrorSchema.parse(unverifiedLogin.body).error.code).toBe("FORBIDDEN");

    const verifyToken = mailer.sent.find((m) => m.to === "unverified@example.com")!.token;
    await agent
      .post("/api/v1/auth/verify-email")
      .set("x-csrf-token", csrf)
      .send({ token: verifyToken });

    // Reusing consumed token fails
    const reuseRes = await agent
      .post("/api/v1/auth/verify-email")
      .set("x-csrf-token", csrf)
      .send({ token: verifyToken });
    expect(reuseRes.status).toBe(400);

    const loginRes = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", csrf)
      .send({ email: "unverified@example.com", password: "StrongPassword1!" });
    expect(loginRes.status).toBe(200);
    const parsed = AuthResponseSchema.parse(loginRes.body);
    expect(parsed.data.user.emailVerified).toBe(true);
    expect(parsed.data.activeOrganization.role).toBe("ADMIN");

    const setCookies = loginRes.headers["set-cookie"] as unknown as string[];
    const sessionCookie = setCookies.find((c) => c.startsWith("maintiq_session="));
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toContain("HttpOnly");
    expect(sessionCookie).toContain("SameSite=Lax");
  });

  it("handles sliding session renewal and hard session expiration", async () => {
    const { app, mailer, advanceTimeMs } = makeTestHarness({
      sessionTtlSeconds: 1000,
      sessionRenewThresholdSeconds: 400,
      sessionMaxLifetimeSeconds: 1500,
    });
    const { agent, csrf } = await registerAndVerify(app, mailer, "session@example.com");

    const loginRes = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", csrf)
      .send({ email: "session@example.com", password: "StrongPassword1!" });
    expect(loginRes.status).toBe(200);
    const initialExpires = new Date(loginRes.body.data.session.expiresAt).getTime();

    // Advance 700s (300s remaining <= 400s threshold -> triggers renewal capped at maxLifetime 1500s)
    advanceTimeMs(700 * 1000);
    const meRenewed = await agent.get("/api/v1/auth/me");
    expect(meRenewed.status).toBe(200);
    const renewedExpires = new Date(meRenewed.body.data.session.expiresAt).getTime();
    expect(renewedExpires).toBeGreaterThan(initialExpires);

    // Advance past maxLifetime (additional 900s -> total 1600s > 1500s)
    advanceTimeMs(900 * 1000);
    const meExpired = await agent.get("/api/v1/auth/me");
    expect(meExpired.status).toBe(401);
    expect(ApiErrorSchema.parse(meExpired.body).error.code).toBe("UNAUTHENTICATED");
  });

  it("supports session listing, logout, and revoking own sessions while blocking cross-user IDOR revocation", async () => {
    const { app, mailer } = makeTestHarness();
    await registerAndVerify(app, mailer, "owner@example.com");
    await registerAndVerify(app, mailer, "attacker@example.com");

    const ownerAgent1 = request.agent(app);
    const csrf1 = await getCsrf(ownerAgent1);
    const l1 = await ownerAgent1
      .post("/api/v1/auth/login")
      .set("x-csrf-token", csrf1)
      .send({ email: "owner@example.com", password: "StrongPassword1!" });
    const session1Id = l1.body.data.session.id as string;

    const ownerAgent2 = request.agent(app);
    const csrf2 = await getCsrf(ownerAgent2);
    const l2 = await ownerAgent2
      .post("/api/v1/auth/login")
      .set("x-csrf-token", csrf2)
      .send({ email: "owner@example.com", password: "StrongPassword1!" });
    const csrfToken2 = l2.body.data.csrfToken as string;

    const listRes = await ownerAgent2.get("/api/v1/auth/sessions");
    expect(listRes.status).toBe(200);
    expect(SessionListResponseSchema.parse(listRes.body).data.sessions).toHaveLength(2);

    // Attacker tries to revoke owner's session1 -> IDOR rejected with 404
    const attackerAgent = request.agent(app);
    const csrfAttacker = await getCsrf(attackerAgent);
    const la = await attackerAgent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", csrfAttacker)
      .send({ email: "attacker@example.com", password: "StrongPassword1!" });
    const attackerCsrf = la.body.data.csrfToken as string;

    const idorRes = await attackerAgent
      .delete(`/api/v1/auth/sessions/${session1Id}`)
      .set("x-csrf-token", attackerCsrf);
    expect(idorRes.status).toBe(404);

    // Owner revokes session1 via session2
    const revokeRes = await ownerAgent2
      .delete(`/api/v1/auth/sessions/${session1Id}`)
      .set("x-csrf-token", csrfToken2);
    expect(revokeRes.status).toBe(200);

    const checkRevoked = await ownerAgent1.get("/api/v1/auth/me");
    expect(checkRevoked.status).toBe(401);

    // Owner logs out of session2
    const logoutRes = await ownerAgent2
      .post("/api/v1/auth/logout")
      .set("x-csrf-token", csrfToken2);
    expect(logoutRes.status).toBe(200);
    expect((await ownerAgent2.get("/api/v1/auth/me")).status).toBe(401);
  });

  it("handles forgot-password and reset-password and revokes all active sessions on reset", async () => {
    const { app, mailer } = makeTestHarness();
    const { agent, csrf } = await registerAndVerify(app, mailer, "reset@example.com");

    const loginRes = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", csrf)
      .send({ email: "reset@example.com", password: "StrongPassword1!" });
    expect(loginRes.status).toBe(200);
    const activeCsrf = loginRes.body.data.csrfToken as string;

    // Unknown email still returns generic 200 (no enumeration)
    const unknownForgot = await agent
      .post("/api/v1/auth/forgot-password")
      .set("x-csrf-token", activeCsrf)
      .send({ email: "nobody@example.com" });
    expect(unknownForgot.status).toBe(200);

    const forgotRes = await agent
      .post("/api/v1/auth/forgot-password")
      .set("x-csrf-token", activeCsrf)
      .send({ email: "reset@example.com" });
    expect(forgotRes.status).toBe(200);

    const resetMail = [...mailer.sent].reverse().find((m) => m.to === "reset@example.com" && m.kind === "password_reset");
    expect(resetMail).toBeDefined();

    const resetRes = await agent
      .post("/api/v1/auth/reset-password")
      .set("x-csrf-token", activeCsrf)
      .send({ token: resetMail!.token, newPassword: "NewStrongPassword2@" });
    expect(resetRes.status).toBe(200);

    // Active session must be revoked after password reset
    const meAfterReset = await agent.get("/api/v1/auth/me");
    expect(meAfterReset.status).toBe(401);

    // Old password rejected, new password succeeds
    const freshAgent = request.agent(app);
    const freshCsrf = await getCsrf(freshAgent);
    const oldLogin = await freshAgent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", freshCsrf)
      .send({ email: "reset@example.com", password: "StrongPassword1!" });
    expect(oldLogin.status).toBe(401);

    const newLogin = await freshAgent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", freshCsrf)
      .send({ email: "reset@example.com", password: "NewStrongPassword2@" });
    expect(newLogin.status).toBe(200);
  });

  it("rate-limits repeated login attempts", async () => {
    const { app, mailer } = makeTestHarness({ rateLimitMaxAttempts: 3 });
    await registerAndVerify(app, mailer, "ratelimit@example.com");

    const agent = request.agent(app);
    const csrf = await getCsrf(agent);

    for (let i = 0; i < 3; i++) {
      const res = await agent
        .post("/api/v1/auth/login")
        .set("x-csrf-token", csrf)
        .send({ email: "ratelimit@example.com", password: "WrongPassword1!" });
      expect(res.status).toBe(401);
    }

    const blocked = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", csrf)
      .send({ email: "ratelimit@example.com", password: "WrongPassword1!" });
    expect(blocked.status).toBe(429);
    expect(ApiErrorSchema.parse(blocked.body).error.code).toBe("RATE_LIMITED");
  });
});
