import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";

describe("loadEnv", () => {
  it("fails with a readable message when required variables are missing", () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });
  it("splits CORS origins", () => {
    const env = loadEnv({
      DATABASE_URL: "postgresql://u:p@h:5432/d",
      REDIS_URL: "redis://h:6379",
      QDRANT_URL: "http://h:6333",
      INTELLIGENCE_URL: "http://h:8000",
      CORS_ORIGINS: "http://a.test, http://b.test",
    });
    expect(env.CORS_ORIGINS).toEqual(["http://a.test", "http://b.test"]);
  });
  it("accepts a configured demo seed password only when it meets the minimum length", () => {
    const config = {
      DATABASE_URL: "postgresql://u:p@h:5432/d",
      QDRANT_URL: "http://h:6333",
      INTELLIGENCE_URL: "http://h:8000",
    };
    expect(loadEnv({ ...config }).DEMO_SEED_PASSWORD).toBeUndefined();
    expect(() => loadEnv({ ...config, DEMO_SEED_PASSWORD: "short" })).toThrow(
      /DEMO_SEED_PASSWORD/,
    );
    expect(
      loadEnv({ ...config, DEMO_SEED_PASSWORD: "Local-Only-Strong-2026!" }).DEMO_SEED_PASSWORD,
    ).toBe("Local-Only-Strong-2026!");
  });
  it("requires Redis or Valkey in production", () => {
    expect(() => loadEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://u:p@h:5432/d",
      QDRANT_URL: "http://h:6333",
      INTELLIGENCE_URL: "http://h:8000",
    })).toThrow(/REDIS_URL: is required in production/);
  });
  it("requires the internal intelligence token in production", () => {
    expect(() => loadEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://u:p@localhost:5432/db",
      REDIS_URL: "redis://localhost:6379",
      QDRANT_URL: "http://localhost:6333",
      INTELLIGENCE_URL: "http://localhost:8000",
    })).toThrow(/INTELLIGENCE_INTERNAL_TOKEN: is required in production/);
  });
});
