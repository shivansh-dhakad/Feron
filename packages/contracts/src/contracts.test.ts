import { describe, expect, it } from "vitest";
import { ApiErrorSchema, ReadinessResponseSchema } from "./index.js";

const meta = { requestId: "req-1", timestamp: new Date().toISOString() };

describe("contracts", () => {
  it("accepts a valid readiness envelope", () => {
    const parsed = ReadinessResponseSchema.safeParse({
      success: true,
      data: {
        status: "ready",
        service: "api",
        version: "0.1.0",
        checks: [{ name: "postgres", status: "up", latencyMs: 3 }],
      },
      meta,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects an unknown error code", () => {
    const parsed = ApiErrorSchema.safeParse({
      success: false,
      error: { code: "NOPE", message: "x" },
      meta,
    });
    expect(parsed.success).toBe(false);
  });
});
