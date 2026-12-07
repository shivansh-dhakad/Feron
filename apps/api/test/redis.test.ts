import { describe, expect, it } from "vitest";
import { createRedis } from "../src/infra/redis.js";

describe("createRedis", () => {
  it("keeps the offline queue enabled so probes during connection do not fail spuriously", () => {
    const redis = createRedis("redis://localhost:6379");
    expect(redis.options.enableOfflineQueue).not.toBe(false);
    expect(redis.options.lazyConnect).toBe(true);
    redis.disconnect();
  });
});
