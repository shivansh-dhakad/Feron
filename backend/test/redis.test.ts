import { describe, expect, it } from "vitest";
import { InMemoryRateLimiter, RedisRateLimiter } from "../src/modules/auth/rate-limiter.js";
import { InMemorySessionCache, RedisSessionCache } from "../src/modules/auth/session-cache.js";
import { createRedis } from "../src/infra/redis.js";
import type { CachedSessionRecord } from "../src/modules/auth/session-cache.js";

describe("createRedis", () => {
  it("keeps the offline queue enabled so probes during connection do not fail spuriously", () => {
    const redis = createRedis("redis://localhost:6379");
    expect(redis.options.enableOfflineQueue).not.toBe(false);
    expect(redis.options.lazyConnect).toBe(true);
    redis.disconnect();
  });

  it("switches rate limits to memory after Redis fails", async () => {
    const redis = createRedis("redis://localhost:6379");
    redis.incr = async () => {
      throw new Error("unavailable");
    };
    const fallback = new InMemoryRateLimiter();
    const limiter = new RedisRateLimiter(redis, fallback);

    expect((await limiter.consume("login", 1, 60_000)).allowed).toBe(true);
    expect((await limiter.consume("login", 1, 60_000)).allowed).toBe(false);
    await limiter.reset("login");
    expect((await limiter.consume("login", 1, 60_000)).allowed).toBe(true);
    redis.disconnect();
  });

  it("switches session caching to memory after Redis fails", async () => {
    const redis = createRedis("redis://localhost:6379");
    redis.get = async () => {
      throw new Error("unavailable");
    };
    const fallback = new InMemorySessionCache();
    const cache = new RedisSessionCache(redis, fallback);
    const record: CachedSessionRecord = {
      sessionId: "session",
      userId: "user",
      organizationId: "organization",
      csrfTokenHash: "csrf",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      maxExpiresAt: new Date(Date.now() + 120_000).toISOString(),
      lastActivityAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      ipAddress: null,
      userAgent: null,
      user: {
        id: "user",
        email: "user@example.com",
        fullName: "Local User",
        emailVerifiedAt: null,
        createdAt: new Date().toISOString(),
      },
      memberships: [{
        organizationId: "organization",
        organizationName: "Local Org",
        organizationSlug: "local-org",
        role: "ADMIN",
      }],
    };

    await cache.get("token");
    await cache.set("token", record, 60);
    expect(await cache.get("token")).toEqual(record);
    await cache.invalidateToken("token");
    expect(await cache.get("token")).toBeNull();
    redis.disconnect();
  });
});
