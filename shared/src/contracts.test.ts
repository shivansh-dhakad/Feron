import { describe, expect, it } from "vitest";
import {
  ALL_PERMISSIONS,
  ApiErrorSchema,
  PasswordSchema,
  ReadinessResponseSchema,
  hasPermission,
} from "./index.js";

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

  it("enforces password policy complexity", () => {
    expect(PasswordSchema.safeParse("short").success).toBe(false);
    expect(PasswordSchema.safeParse("alllowercase123!").success).toBe(false);
    expect(PasswordSchema.safeParse("ValidPassw0rd!").success).toBe(true);
  });

  it("maps role permissions across ADMIN, MAINTENANCE_ENGINEER, ANALYST, and VIEWER", () => {
    for (const perm of ALL_PERMISSIONS) {
      expect(hasPermission("ADMIN", perm)).toBe(true);
    }
    expect(hasPermission("MAINTENANCE_ENGINEER", "investigations:approve")).toBe(true);
    expect(hasPermission("MAINTENANCE_ENGINEER", "settings:manage_members")).toBe(false);
    expect(hasPermission("ANALYST", "diagnostics:run")).toBe(true);
    expect(hasPermission("ANALYST", "reports:approve")).toBe(false);
    expect(hasPermission("VIEWER", "machines:read")).toBe(true);
    expect(hasPermission("VIEWER", "machines:write")).toBe(false);
  });
});
