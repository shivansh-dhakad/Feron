import { ReadinessResponseSchema, LivenessResponseSchema, ApiErrorSchema } from "@maintiq/contracts";
import pino from "pino";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { DependencyProbe } from "../src/modules/health/probes.js";
import { loadEnv } from "../src/config/env.js";

const env = loadEnv({
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  REDIS_URL: "redis://localhost:6379",
  QDRANT_URL: "http://localhost:6333",
  INTELLIGENCE_URL: "http://localhost:8000",
  HEALTH_PROBE_TIMEOUT_MS: "300",
});
const logger = pino({ level: "silent" });
const up = (name: string): DependencyProbe => ({ name, check: async () => undefined });
const down = (name: string): DependencyProbe => ({
  name,
  check: async () => {
    throw new Error("connection refused");
  },
});
const hang = (name: string): DependencyProbe => ({ name, check: () => new Promise(() => undefined) });

describe("health endpoints", () => {
  it("liveness does not depend on probes", async () => {
    const app = createApp({ env, logger, probes: [down("postgres")] });
    const res = await request(app).get("/api/v1/health/live");
    expect(res.status).toBe(200);
    expect(LivenessResponseSchema.safeParse(res.body).success).toBe(true);
    expect(res.headers["x-request-id"]).toBeTruthy();
  });

  it("readiness returns 200 when all dependencies are up", async () => {
    const app = createApp({ env, logger, probes: [up("postgres"), up("redis")] });
    const res = await request(app).get("/api/v1/health/ready");
    expect(res.status).toBe(200);
    const parsed = ReadinessResponseSchema.parse(res.body);
    expect(parsed.data.status).toBe("ready");
  });

  it("readiness returns 503 and names the failing dependency", async () => {
    const app = createApp({ env, logger, probes: [up("postgres"), down("redis")] });
    const res = await request(app).get("/api/v1/health/ready");
    expect(res.status).toBe(503);
    const parsed = ReadinessResponseSchema.parse(res.body);
    expect(parsed.data.status).toBe("not_ready");
    expect(parsed.data.checks.find((c) => c.name === "redis")?.status).toBe("down");
  });

  it("readiness treats a hanging probe as down within the timeout", async () => {
    const app = createApp({ env, logger, probes: [hang("qdrant")] });
    const started = Date.now();
    const res = await request(app).get("/api/v1/health/ready");
    expect(res.status).toBe(503);
    expect(Date.now() - started).toBeLessThan(1500);
  });
});

describe("error handling", () => {
  it("returns the error envelope for unknown routes", async () => {
    const app = createApp({ env, logger, probes: [] });
    const res = await request(app).get("/api/v1/nope");
    expect(res.status).toBe(404);
    expect(ApiErrorSchema.parse(res.body).error.code).toBe("NOT_FOUND");
  });

  it("returns a validation error for malformed JSON", async () => {
    const app = createApp({ env, logger, probes: [] });
    const res = await request(app).post("/api/v1/health/live").set("content-type", "application/json").send("{bad");
    expect(res.status).toBe(400);
    expect(ApiErrorSchema.parse(res.body).error.code).toBe("VALIDATION_ERROR");
  });

  it("ignores unsafe incoming request ids", async () => {
    const app = createApp({ env, logger, probes: [] });
    const res = await request(app).get("/api/v1/health/live").set("x-request-id", "bad id with spaces");
    expect(res.headers["x-request-id"]).not.toBe("bad id with spaces");
  });
});
