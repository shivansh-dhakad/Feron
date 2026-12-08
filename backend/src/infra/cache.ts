import { createHash, randomUUID } from "node:crypto";
import type { Redis } from "ioredis";
import type { Logger } from "pino";

export const CACHE_CATEGORIES = [
  "embedding",
  "dense_retrieval",
  "hybrid_retrieval",
  "llm_response",
  "machine_metadata",
  "dashboard_stats",
] as const;

export type CacheCategory = (typeof CACHE_CATEGORIES)[number];
export type CacheEvent = "hits" | "misses" | "errors" | "evictions";

const METRICS_TTL_SECONDS = 60 * 60 * 24 * 90;
const CACHE_INDEX_TTL_SECONDS = 60 * 60 * 24 * 30;
const RELEASE_LOCK_SCRIPT =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0';

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function assertPipelineSucceeded(
  results: Array<[Error | null, unknown] | null> | null,
): void {
  if (!results) throw new Error("Redis pipeline returned no result");
  const failure = results.find((result) => result?.[0]);
  if (failure?.[0]) throw failure[0];
}

export class RedisCacheService {
  constructor(
    private readonly redis: Redis,
    private readonly logger: Logger,
  ) {}

  private organizationHash(organizationId: string): string {
    return digest(organizationId);
  }

  private cacheKey(
    category: CacheCategory,
    organizationId: string,
    authorizationScope: string,
    keyParts: unknown,
  ): string {
    return [
      "maintiq:cache",
      category,
      this.organizationHash(organizationId),
      digest(authorizationScope),
      digest(stableJson(keyParts)),
    ].join(":");
  }

  private indexKey(category: CacheCategory, organizationId: string): string {
    return `maintiq:cache:index:${this.organizationHash(organizationId)}:${category}`;
  }

  private generationKey(category: CacheCategory, organizationId: string): string {
    return `maintiq:cache:generation:${this.organizationHash(organizationId)}:${category}`;
  }

  private async record(
    category: CacheCategory,
    organizationId: string,
    event: CacheEvent,
    latencyMs = 0,
    avoidedProviderCall = false,
    eventCount = 1,
  ): Promise<void> {
    const orgHash = this.organizationHash(organizationId);
    const bucket = Math.floor(Date.now() / 900_000);
    const fields: Record<string, number> = { [event]: eventCount };
    if (event === "hits" || event === "misses") {
      fields["latency_total_ms"] = latencyMs;
      fields["latency_samples"] = 1;
    }
    if (avoidedProviderCall) fields["avoided_provider_calls"] = 1;
    const keys = [
      `maintiq:cache:metrics:${orgHash}:${category}`,
      `maintiq:cache:timeseries:${orgHash}:${category}:${bucket}`,
    ];
    const pipeline = this.redis.pipeline();
    for (const key of keys) {
      for (const [field, value] of Object.entries(fields)) {
        pipeline.hincrbyfloat(key, field, value);
      }
      pipeline.expire(key, METRICS_TTL_SECONDS);
    }
    assertPipelineSucceeded(await pipeline.exec());
  }

  private async recordError(
    category: CacheCategory,
    organizationId: string,
    error: unknown,
  ): Promise<void> {
    this.logger.warn(
      { category, organizationHash: this.organizationHash(organizationId), err: error },
      "Redis cache operation failed; computing without the cache",
    );
    try {
      await this.record(category, organizationId, "errors");
    } catch (metricError) {
      this.logger.warn(
        { category, err: metricError },
        "Failed to record Redis cache error metric",
      );
    }
  }

  async getOrCompute<T>(
    category: CacheCategory,
    organizationId: string,
    authorizationScope: string,
    keyParts: unknown,
    ttlSeconds: number,
    compute: () => Promise<T>,
    avoidedProviderCall = false,
  ): Promise<T> {
    if (!Number.isInteger(ttlSeconds) || ttlSeconds <= 0) {
      throw new RangeError("Cache TTL must be a positive integer");
    }
    const started = performance.now();
    let key = "";
    let lockKey = "";
    let lockToken = "";
    let hasLock = false;
    try {
      const generation = (await this.redis.get(this.generationKey(category, organizationId))) ?? "0";
      key = `${this.cacheKey(category, organizationId, authorizationScope, keyParts)}:${generation}`;
      lockKey = `${key}:lock`;
      const cached = await this.redis.get(key);
      if (cached !== null) {
        const value = JSON.parse(cached) as T;
        await this.record(category, organizationId, "hits", performance.now() - started, avoidedProviderCall);
        return value;
      }
      await this.redis.srem(this.indexKey(category, organizationId), key);
      lockToken = randomUUID();
      hasLock = (await this.redis.set(lockKey, lockToken, "EX", 120, "NX")) === "OK";
      if (!hasLock) {
        const deadline = Date.now() + 120_000;
        while (Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, 50));
          const filled = await this.redis.get(key);
          if (filled !== null) {
            const value = JSON.parse(filled) as T;
            await this.record(category, organizationId, "hits", performance.now() - started, avoidedProviderCall);
            return value;
          }
          hasLock = (await this.redis.set(lockKey, lockToken, "EX", 120, "NX")) === "OK";
          if (hasLock) break;
        }
        if (!hasLock) throw new Error("Timed out waiting for a Redis cache fill");
      }
      await this.record(category, organizationId, "misses", performance.now() - started);
    } catch (error) {
      if (hasLock && lockToken) {
        try {
          await this.redis.eval(RELEASE_LOCK_SCRIPT, 1, lockKey, lockToken);
        } catch (lockError) {
          await this.recordError(category, organizationId, lockError);
        }
      }
      await this.recordError(category, organizationId, error);
      return compute();
    }

    let value: T;
    try {
      value = await compute();
    } catch (error) {
      try {
        await this.redis.eval(RELEASE_LOCK_SCRIPT, 1, lockKey, lockToken);
      } catch (lockError) {
        await this.recordError(category, organizationId, lockError);
      }
      throw error;
    }

    try {
      const pipeline = this.redis.pipeline();
      pipeline.set(key, JSON.stringify(value), "EX", ttlSeconds);
      pipeline.sadd(this.indexKey(category, organizationId), key);
      pipeline.expire(this.indexKey(category, organizationId), CACHE_INDEX_TTL_SECONDS);
      assertPipelineSucceeded(await pipeline.exec());
    } catch (error) {
      await this.recordError(category, organizationId, error);
    } finally {
      try {
        await this.redis.eval(RELEASE_LOCK_SCRIPT, 1, lockKey, lockToken);
      } catch (error) {
        await this.recordError(category, organizationId, error);
      }
    }
    return value;
  }

  async invalidate(category: CacheCategory, organizationId: string): Promise<number> {
    const indexKey = this.indexKey(category, organizationId);
    try {
      await this.redis.incr(this.generationKey(category, organizationId));
      const keys = await this.redis.smembers(indexKey);
      let removed = 0;
      for (let offset = 0; offset < keys.length; offset += 500) {
        const pipeline = this.redis.pipeline();
        pipeline.del(...keys.slice(offset, offset + 500));
        const results = await pipeline.exec();
        assertPipelineSucceeded(results);
        const result = results?.[0]?.[1];
        removed += typeof result === "number" ? result : 0;
      }
      await this.redis.del(indexKey);
      if (removed > 0) {
        await this.record(category, organizationId, "evictions", 0, false, removed);
      }
      return removed;
    } catch (error) {
      await this.recordError(category, organizationId, error);
      return 0;
    }
  }
}
