import { Router, type Request, type Response } from "express";
import { createHash } from "node:crypto";
import type { Redis } from "ioredis";
import { z } from "zod";
import { CACHE_CATEGORIES, RedisCacheService, type CacheCategory } from "../../infra/cache.js";
import { sendSuccess } from "../../lib/respond.js";
import { getAuthContext } from "../../middleware/authenticate.js";
import { asyncHandler } from "../../middleware/async-handler.js";
import { requirePermission } from "../../middleware/require-permission.js";
import type { AuthRepository } from "../auth/auth.repository.js";

const Range = z.enum(["1h", "24h", "7d", "30d"]).default("24h");
const Query = z.object({
  range: Range,
  category: z.enum(CACHE_CATEGORIES).optional(),
});
const RANGE_SECONDS: Record<z.infer<typeof Range>, number> = {
  "1h": 60 * 60,
  "24h": 60 * 60 * 24,
  "7d": 60 * 60 * 24 * 7,
  "30d": 60 * 60 * 24 * 30,
};
const BUCKET_SECONDS = 15 * 60;

interface CacheMetrics {
  category: CacheCategory;
  hits: number;
  misses: number;
  errors: number;
  evictions: number;
  hitRate: number;
  missRate: number;
  requestVolume: number;
  averageCacheLatencyMs: number;
  avoidedProviderCalls: number;
}

interface BucketMetrics {
  timestamp: string;
  hits: number;
  misses: number;
  requestVolume: number;
  averageCacheLatencyMs: number;
}

function organizationId(res: Response): string {
  return getAuthContext(res).auth.activeOrganization.organizationId;
}

function authorizationScope(res: Response): string {
  const auth = getAuthContext(res).auth;
  return `${auth.user.id}:${auth.activeOrganization.role}`;
}

function toNumber(value: string | undefined): number {
  const result = Number(value ?? 0);
  return Number.isFinite(result) ? result : 0;
}

function metricsFrom(
  category: CacheCategory,
  fields: Record<string, string>,
): CacheMetrics {
  const hits = toNumber(fields["hits"]);
  const misses = toNumber(fields["misses"]);
  const requests = hits + misses;
  return {
    category,
    hits,
    misses,
    errors: toNumber(fields["errors"]),
    evictions: toNumber(fields["evictions"]),
    hitRate: requests === 0 ? 0 : (hits / requests) * 100,
    missRate: requests === 0 ? 0 : (misses / requests) * 100,
    requestVolume: requests,
    averageCacheLatencyMs:
      toNumber(fields["latency_samples"]) === 0
        ? 0
        : toNumber(fields["latency_total_ms"]) / toNumber(fields["latency_samples"]),
    avoidedProviderCalls: toNumber(fields["avoided_provider_calls"]),
  };
}

function sumMetrics(categories: CacheMetrics[]): Omit<CacheMetrics, "category"> {
  const totals = categories.reduce(
    (result, item) => ({
      hits: result.hits + item.hits,
      misses: result.misses + item.misses,
      errors: result.errors + item.errors,
      evictions: result.evictions + item.evictions,
      requestVolume: result.requestVolume + item.requestVolume,
      latencyWeighted: result.latencyWeighted + item.averageCacheLatencyMs * (item.hits + item.misses),
      avoidedProviderCalls: result.avoidedProviderCalls + item.avoidedProviderCalls,
    }),
    {
      hits: 0,
      misses: 0,
      errors: 0,
      evictions: 0,
      requestVolume: 0,
      latencyWeighted: 0,
      avoidedProviderCalls: 0,
    },
  );
  return {
    hits: totals.hits,
    misses: totals.misses,
    errors: totals.errors,
    evictions: totals.evictions,
    hitRate: totals.requestVolume === 0 ? 0 : (totals.hits / totals.requestVolume) * 100,
    missRate: totals.requestVolume === 0 ? 0 : (totals.misses / totals.requestVolume) * 100,
    requestVolume: totals.requestVolume,
    averageCacheLatencyMs:
      totals.requestVolume === 0 ? 0 : totals.latencyWeighted / totals.requestVolume,
    avoidedProviderCalls: totals.avoidedProviderCalls,
  };
}

async function readCategory(
  redis: Redis,
  organizationIdValue: string,
  category: CacheCategory,
  range: z.infer<typeof Range>,
): Promise<CacheMetrics> {
  const nowBucket = Math.floor(Date.now() / 1000 / BUCKET_SECONDS);
  const firstBucket = Math.floor(
    (Date.now() - RANGE_SECONDS[range] * 1000) / 1000 / BUCKET_SECONDS,
  );
  const fields: Record<string, string> = {};
  const orgHash = createHash("sha256").update(organizationIdValue).digest("hex");
  for (let start = firstBucket; start <= nowBucket; start += 200) {
    const end = Math.min(nowBucket, start + 199);
    const pipeline = redis.pipeline();
    for (let bucket = start; bucket <= end; bucket += 1) {
      pipeline.hgetall(`maintiq:cache:timeseries:${orgHash}:${category}:${bucket}`);
    }
    const results = await pipeline.exec();
    if (!results) throw new Error("Redis returned no cache analytics results");
    for (const [error, row] of results) {
      if (error) throw error;
      if (row && typeof row === "object") {
        for (const [field, value] of Object.entries(row)) {
          fields[field] = String(toNumber(fields[field]) + toNumber(String(value)));
        }
      }
    }
  }
  return metricsFrom(category, fields);
}

function query(req: Request): z.infer<typeof Query> {
  return Query.parse(req.query);
}

function unavailable(res: Response): void {
  sendSuccess(res, { available: false, source: "redis", message: "Redis cache metrics are unavailable" });
}

function buildCacheData(
  categoryMetrics: CacheMetrics[],
  range: z.infer<typeof Range>,
) {
  return {
    available: true,
    source: "redis",
    hasMeasurements: categoryMetrics.some(
      (item) => item.hits + item.misses + item.errors + item.evictions > 0,
    ),
    range,
    collectedAt: new Date().toISOString(),
    totals: sumMetrics(categoryMetrics),
    categories: categoryMetrics,
  };
}

export function analyticsRoutes(
  redis: Redis | undefined,
  repo: AuthRepository,
  cache: RedisCacheService | undefined,
): Router {
  const router = Router();
  router.use(requirePermission("reports:read", repo));

  router.get(
    "/cache",
    asyncHandler(async (req, res) => {
      if (!redis || !cache) return unavailable(res);
      const filters = query(req);
      const orgId = organizationId(res);
      const categories = filters.category ? [filters.category] : [...CACHE_CATEGORIES];
      const data = await cache.getOrCompute(
        "dashboard_stats",
        orgId,
        authorizationScope(res),
        { view: "cache", ...filters },
        15,
        async () => {
          const metrics = await Promise.all(
            categories.map((category) => readCategory(redis, orgId, category, filters.range)),
          );
          return buildCacheData(metrics, filters.range);
        },
      );
      sendSuccess(res, data);
    }),
  );

  router.get(
    "/cache/timeseries",
    asyncHandler(async (req, res) => {
      if (!redis || !cache) return unavailable(res);
      const filters = query(req);
      const orgId = organizationId(res);
      const categories = filters.category ? [filters.category] : [...CACHE_CATEGORIES];
      const data = await cache.getOrCompute(
        "dashboard_stats",
        orgId,
        authorizationScope(res),
        { view: "timeseries", ...filters },
        15,
        async () => {
          const now = Date.now();
          const first = Math.floor((now - RANGE_SECONDS[filters.range] * 1000) / 1000 / BUCKET_SECONDS);
          const last = Math.floor(now / 1000 / BUCKET_SECONDS);
          const orgHash = createHash("sha256").update(orgId).digest("hex");
          const buckets: BucketMetrics[] = [];
          for (let start = first; start <= last; start += 200) {
            const end = Math.min(last, start + 199);
            const pipeline = redis.pipeline();
            for (let bucket = start; bucket <= end; bucket += 1) {
              for (const category of categories) {
                pipeline.hgetall(`maintiq:cache:timeseries:${orgHash}:${category}:${bucket}`);
              }
            }
            const rows = await pipeline.exec();
            if (!rows) throw new Error("Redis returned no cache timeseries results");
            let offset = 0;
            for (let bucket = start; bucket <= end; bucket += 1) {
              const combined: Record<string, string> = {};
              for (const _category of categories) {
                const row = rows[offset++];
                if (!row) throw new Error("Redis returned an incomplete cache timeseries result");
                if (row[0]) throw row[0];
                if (row[1] && typeof row[1] === "object") {
                  for (const [field, value] of Object.entries(row[1])) {
                    combined[field] = String(toNumber(combined[field]) + toNumber(String(value)));
                  }
                }
              }
              const metrics = metricsFrom("dashboard_stats", combined);
              buckets.push({
                timestamp: new Date(bucket * BUCKET_SECONDS * 1000).toISOString(),
                hits: metrics.hits,
                misses: metrics.misses,
                requestVolume: metrics.requestVolume,
                averageCacheLatencyMs: metrics.averageCacheLatencyMs,
              });
            }
          }
          return {
            available: true,
            source: "redis",
            hasMeasurements: buckets.some((bucket) => bucket.requestVolume > 0),
            range: filters.range,
            buckets,
          };
        },
      );
      sendSuccess(res, data);
    }),
  );

  router.get(
    "/performance",
    asyncHandler(async (req, res) => {
      if (!redis || !cache) return unavailable(res);
      const filters = query(req);
      const orgId = organizationId(res);
      const data = await cache.getOrCompute(
        "dashboard_stats",
        orgId,
        authorizationScope(res),
        { view: "performance", ...filters },
        15,
        async () => {
          const categories = filters.category ? [filters.category] : [...CACHE_CATEGORIES];
          const metrics = await Promise.all(
            categories.map((category) => readCategory(redis, orgId, category, filters.range)),
          );
          return {
            available: true,
            source: "redis",
            hasMeasurements: metrics.some(
              (item) => item.hits + item.misses + item.errors + item.evictions > 0,
            ),
            range: filters.range,
            totals: sumMetrics(metrics),
            categories: metrics.map(({ category, averageCacheLatencyMs, requestVolume, hitRate, missRate, avoidedProviderCalls }) => ({
              category,
              averageCacheLatencyMs,
              requestVolume,
              hitRate,
              missRate,
              avoidedProviderCalls,
            })),
          };
        },
      );
      sendSuccess(res, data);
    }),
  );

  return router;
}
