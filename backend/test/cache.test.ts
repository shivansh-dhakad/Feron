import { createHash } from "node:crypto";
import type { Redis } from "ioredis";
import pino from "pino";
import { describe, expect, it } from "vitest";
import { RedisCacheService } from "../src/infra/cache.js";

class FakePipeline {
  private readonly commands: Array<() => unknown> = [];

  constructor(private readonly client: FakeRedis) {}

  hincrbyfloat(key: string, field: string, amount: number): this {
    this.commands.push(() => this.client.hincrbyfloat(key, field, amount));
    return this;
  }

  expire(_key: string, _seconds: number): this {
    this.commands.push(() => 1);
    return this;
  }

  set(key: string, value: string, ...args: (string | number)[]): this {
    this.commands.push(() => this.client.set(key, value, ...args));
    return this;
  }

  sadd(key: string, value: string): this {
    this.commands.push(() => this.client.sadd(key, value));
    return this;
  }

  del(...keys: string[]): this {
    this.commands.push(() => this.client.del(...keys));
    return this;
  }

  async exec(): Promise<Array<[Error | null, unknown]>> {
    return Promise.all(this.commands.map(async (execute) => [null, await execute()]));
  }
}

class FakeRedis {
  readonly values = new Map<string, string>();
  readonly sets = new Map<string, Set<string>>();
  readonly hashes = new Map<string, Map<string, number>>();

  pipeline(): FakePipeline {
    return new FakePipeline(this);
  }

  async get(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async set(key: string, value: string, ...args: (string | number)[]): Promise<string | null> {
    if (args.includes("NX") && this.values.has(key)) return null;
    this.values.set(key, value);
    return "OK";
  }

  async eval(_script: string, _keyCount: number, key: string, token: string): Promise<number> {
    if (this.values.get(key) !== token) return 0;
    this.values.delete(key);
    return 1;
  }

  hincrbyfloat(key: string, field: string, amount: number): number {
    const hash = this.hashes.get(key) ?? new Map<string, number>();
    const value = (hash.get(field) ?? 0) + amount;
    hash.set(field, value);
    this.hashes.set(key, hash);
    return value;
  }

  sadd(key: string, value: string): number {
    const set = this.sets.get(key) ?? new Set<string>();
    const before = set.size;
    set.add(value);
    this.sets.set(key, set);
    return Number(set.size > before);
  }

  async srem(key: string, value: string): Promise<number> {
    const set = this.sets.get(key);
    if (!set) return 0;
    return Number(set.delete(value));
  }

  async smembers(key: string): Promise<string[]> {
    return [...(this.sets.get(key) ?? [])];
  }

  async del(...keys: string[]): Promise<number> {
    let removed = 0;
    for (const key of keys) {
      removed += Number(this.values.delete(key));
      removed += Number(this.sets.delete(key));
      removed += Number(this.hashes.delete(key));
    }
    return removed;
  }

  async incr(key: string): Promise<number> {
    const value = Number(this.values.get(key) ?? 0) + 1;
    this.values.set(key, String(value));
    return value;
  }
}

function createCache(): { cache: RedisCacheService; redis: FakeRedis } {
  const redis = new FakeRedis();
  return {
    redis,
    cache: new RedisCacheService(redis as unknown as Redis, pino({ level: "silent" })),
  };
}

function metricKey(organizationId: string, category: string): string {
  const hash = createHash("sha256").update(organizationId).digest("hex");
  return `maintiq:cache:metrics:${hash}:${category}`;
}

describe("RedisCacheService", () => {
  it("isolates values by organization and authorization scope and counts Redis activity", async () => {
    const { cache, redis } = createCache();
    let computed = 0;
    const read = (organization: string, user: string) =>
      cache.getOrCompute("machine_metadata", organization, user, { machineId: "machine-1" }, 60, async () => {
        computed += 1;
        return { owner: organization, user };
      });

    await read("organization-a", "user-a");
    await read("organization-a", "user-a");
    await read("organization-b", "user-a");
    await read("organization-a", "user-b");

    expect(computed).toBe(3);
    expect(redis.hashes.get(metricKey("organization-a", "machine_metadata"))?.get("hits")).toBe(1);
    expect(redis.hashes.get(metricKey("organization-a", "machine_metadata"))?.get("misses")).toBe(2);
    expect(redis.hashes.get(metricKey("organization-b", "machine_metadata"))?.get("misses")).toBe(1);
  });

  it("invalidates old entries and changes the generation used in subsequent keys", async () => {
    const { cache, redis } = createCache();
    let computed = 0;
    const load = () =>
      cache.getOrCompute("machine_metadata", "organization-a", "user-a", { id: "machine-1" }, 60, async () => ++computed);

    expect(await load()).toBe(1);
    expect(await cache.invalidate("machine_metadata", "organization-a")).toBe(1);
    expect(await load()).toBe(2);
    expect(redis.hashes.get(metricKey("organization-a", "machine_metadata"))?.get("evictions")).toBe(1);
  });
});
