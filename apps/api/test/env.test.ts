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
});
