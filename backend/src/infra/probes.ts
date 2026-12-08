import type { Redis } from "ioredis";
import type { PrismaClient } from "@prisma/client";
import type { Env } from "../config/env.js";
import { httpGet } from "../lib/http.js";
import type { DependencyProbe } from "../modules/health/probes.js";
import type { IntelligenceClient } from "./intelligence-client.js";

export function buildProbes(deps: {
  env: Pick<Env, "NODE_ENV" | "QDRANT_URL" | "QDRANT_API_KEY" | "HEALTH_PROBE_TIMEOUT_MS">;
  prisma: PrismaClient;
  redis?: Redis;
  intelligence: IntelligenceClient;
}): DependencyProbe[] {
  const { env, prisma, redis, intelligence } = deps;
  const probes: DependencyProbe[] = [
    {
      name: "postgres",
      check: async () => {
        await prisma.$queryRaw`SELECT 1`;
      },
    },
  ];
  if (redis && env.NODE_ENV !== "development") probes.push({
      name: "redis",
      check: async () => {
        if (redis.status === "wait" || redis.status === "end") await redis.connect();
        const pong = await redis.ping();
        if (pong !== "PONG") throw new Error(`unexpected PING reply: ${pong}`);
      },
    });
  probes.push(
    {
      name: "qdrant",
      check: async () => {
        const res = await httpGet(`${env.QDRANT_URL}/healthz`, {
          timeoutMs: env.HEALTH_PROBE_TIMEOUT_MS,
          headers: env.QDRANT_API_KEY ? { "api-key": env.QDRANT_API_KEY } : undefined,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      },
    },
    {
      name: "intelligence",
      check: async () => {
        await intelligence.liveness();
      },
    },
  );
  return probes;
}
