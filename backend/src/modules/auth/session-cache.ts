import type { Redis } from "ioredis";
import type { Role } from "@maintiq/contracts";

export interface CachedSessionRecord {
  sessionId: string;
  userId: string;
  organizationId: string;
  csrfTokenHash: string;
  expiresAt: string;
  maxExpiresAt: string;
  lastActivityAt: string;
  createdAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  user: {
    id: string;
    email: string;
    fullName: string;
    emailVerifiedAt: string | null;
    createdAt: string;
  };
  memberships: {
    organizationId: string;
    organizationName: string;
    organizationSlug: string;
    role: Role;
  }[];
}

export interface SessionCache {
  get(tokenHash: string): Promise<CachedSessionRecord | null>;
  set(tokenHash: string, record: CachedSessionRecord, ttlSeconds: number): Promise<void>;
  invalidateToken(tokenHash: string): Promise<void>;
  invalidateUser(userId: string): Promise<void>;
  invalidateOrganization(organizationId: string): Promise<void>;
}

export class NoopSessionCache implements SessionCache {
  async get(): Promise<CachedSessionRecord | null> {
    return null;
  }
  async set(): Promise<void> {}
  async invalidateToken(): Promise<void> {}
  async invalidateUser(): Promise<void> {}
  async invalidateOrganization(): Promise<void> {}
}

/** Development-only cache. Sessions remain persisted in PostgreSQL; this only avoids repeat reads. */
export class InMemorySessionCache implements SessionCache {
  private readonly records = new Map<string, CachedSessionRecord>();

  async get(tokenHash: string): Promise<CachedSessionRecord | null> {
    const record = this.records.get(tokenHash);
    if (!record || new Date(record.expiresAt).getTime() <= Date.now()) {
      this.records.delete(tokenHash);
      return null;
    }
    return record;
  }
  async set(tokenHash: string, record: CachedSessionRecord): Promise<void> { this.records.set(tokenHash, record); }
  async invalidateToken(tokenHash: string): Promise<void> { this.records.delete(tokenHash); }
  async invalidateUser(userId: string): Promise<void> {
    for (const [key, value] of this.records) if (value.userId === userId) this.records.delete(key);
  }
  async invalidateOrganization(organizationId: string): Promise<void> {
    for (const [key, value] of this.records) if (value.organizationId === organizationId) this.records.delete(key);
  }
}

export class RedisSessionCache implements SessionCache {
  private usingFallback = false;

  constructor(
    private readonly redis: Redis,
    private readonly fallback?: SessionCache,
    private readonly onFallback?: () => void,
  ) {}

  private tokenKey(tokenHash: string): string {
    return `sess:${tokenHash}`;
  }

  private userSetKey(userId: string): string {
    return `sess_user:${userId}`;
  }

  private orgSetKey(orgId: string): string {
    return `sess_org:${orgId}`;
  }

  async get(tokenHash: string): Promise<CachedSessionRecord | null> {
    if (this.usingFallback) return this.fallback!.get(tokenHash);
    try {
      const raw = await this.redis.get(this.tokenKey(tokenHash));
      if (!raw) return null;
      return JSON.parse(raw) as CachedSessionRecord;
    } catch {
      if (this.fallback) {
        this.useFallback();
        return this.fallback.get(tokenHash);
      }
      return null;
    }
  }

  async set(tokenHash: string, record: CachedSessionRecord, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) return;
    if (this.usingFallback) return this.fallback!.set(tokenHash, record, ttlSeconds);
    try {
      const pipeline = this.redis.pipeline();
      pipeline.set(this.tokenKey(tokenHash), JSON.stringify(record), "EX", ttlSeconds);
      pipeline.sadd(this.userSetKey(record.userId), tokenHash);
      pipeline.expire(this.userSetKey(record.userId), ttlSeconds);
      for (const m of record.memberships) {
        pipeline.sadd(this.orgSetKey(m.organizationId), tokenHash);
        pipeline.expire(this.orgSetKey(m.organizationId), ttlSeconds);
      }
      await pipeline.exec();
    } catch {
      if (this.fallback) {
        this.useFallback();
        await this.fallback.set(tokenHash, record, ttlSeconds);
        return;
      }
      // Cache write failures never block authentication; DB remains source of truth.
    }
  }

  async invalidateToken(tokenHash: string): Promise<void> {
    if (this.usingFallback) return this.fallback!.invalidateToken(tokenHash);
    try {
      await this.redis.del(this.tokenKey(tokenHash));
    } catch {
      if (this.fallback) {
        this.useFallback();
        await this.fallback.invalidateToken(tokenHash);
        return;
      }
      // Best-effort cache invalidation.
    }
  }

  async invalidateUser(userId: string): Promise<void> {
    if (this.usingFallback) return this.fallback!.invalidateUser(userId);
    try {
      const hashes = await this.redis.smembers(this.userSetKey(userId));
      if (hashes.length > 0) {
        await this.redis.del(...hashes.map((h: string) => this.tokenKey(h)));
      }
      await this.redis.del(this.userSetKey(userId));
    } catch {
      if (this.fallback) {
        this.useFallback();
        await this.fallback.invalidateUser(userId);
        return;
      }
      // Best-effort cache invalidation.
    }
  }

  async invalidateOrganization(organizationId: string): Promise<void> {
    if (this.usingFallback) return this.fallback!.invalidateOrganization(organizationId);
    try {
      const hashes = await this.redis.smembers(this.orgSetKey(organizationId));
      if (hashes.length > 0) {
        await this.redis.del(...hashes.map((h: string) => this.tokenKey(h)));
      }
      await this.redis.del(this.orgSetKey(organizationId));
    } catch {
      if (this.fallback) {
        this.useFallback();
        await this.fallback.invalidateOrganization(organizationId);
        return;
      }
      // Best-effort cache invalidation.
    }
  }

  private useFallback(): void {
    if (this.usingFallback) return;
    this.usingFallback = true;
    this.onFallback?.();
  }
}
