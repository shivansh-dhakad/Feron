import type { Redis } from "ioredis";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

export interface RateLimiter {
  consume(key: string, maxAttempts: number, windowMs: number): Promise<RateLimitResult>;
  reset(key: string): Promise<void>;
}

export class InMemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, { count: number; resetAtMs: number }>();

  async consume(key: string, maxAttempts: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAtMs <= now) {
      const resetAtMs = now + windowMs;
      this.buckets.set(key, { count: 1, resetAtMs });
      return { allowed: true, remaining: Math.max(0, maxAttempts - 1), resetAtMs };
    }

    existing.count += 1;
    const allowed = existing.count <= maxAttempts;
    return {
      allowed,
      remaining: Math.max(0, maxAttempts - existing.count),
      resetAtMs: existing.resetAtMs,
    };
  }

  async reset(key: string): Promise<void> {
    this.buckets.delete(key);
  }
}

export class RedisRateLimiter implements RateLimiter {
  private usingFallback = false;

  constructor(
    private readonly redis: Redis,
    private readonly fallback?: RateLimiter,
    private readonly onFallback?: () => void,
  ) {}

  async consume(key: string, maxAttempts: number, windowMs: number): Promise<RateLimitResult> {
    if (this.usingFallback) {
      return this.fallback!.consume(key, maxAttempts, windowMs);
    }

    const redisKey = `rl:${key}`;
    try {
      const count = await this.redis.incr(redisKey);
      if (count === 1) {
        await this.redis.pexpire(redisKey, windowMs);
      }
      const pttl = await this.redis.pttl(redisKey);
      const resetAtMs = Date.now() + (pttl > 0 ? pttl : windowMs);
      return {
        allowed: count <= maxAttempts,
        remaining: Math.max(0, maxAttempts - count),
        resetAtMs,
      };
    } catch (error) {
      if (!this.fallback) throw error;
      this.useFallback();
      return this.fallback.consume(key, maxAttempts, windowMs);
    }
  }

  async reset(key: string): Promise<void> {
    if (this.usingFallback) {
      await this.fallback!.reset(key);
      return;
    }

    try {
      await this.redis.del(`rl:${key}`);
    } catch (error) {
      if (!this.fallback) throw error;
      this.useFallback();
      await this.fallback.reset(key);
    }
  }

  private useFallback(): void {
    if (this.usingFallback) return;
    this.usingFallback = true;
    this.onFallback?.();
  }
}
