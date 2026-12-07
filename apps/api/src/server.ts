import { env } from "./config/index.js";
import { createApp } from "./app.js";
import { createLogger } from "./lib/logger.js";
import { disconnectPrisma, getPrisma } from "./infra/prisma.js";
import { createRedis } from "./infra/redis.js";
import { IntelligenceClient } from "./infra/intelligence-client.js";
import { buildProbes } from "./infra/probes.js";

const logger = createLogger(env);
const prisma = getPrisma(env.DATABASE_URL);
const redis = createRedis(env.REDIS_URL);
const intelligence = new IntelligenceClient(
  env.INTELLIGENCE_URL,
  env.INTELLIGENCE_TIMEOUT_MS,
  env.INTELLIGENCE_MAX_RETRIES,
);

const app = createApp({ env, logger, probes: buildProbes({ env, prisma, redis, intelligence }) });
const server = app.listen(env.API_PORT, env.API_HOST, () => {
  logger.info({ host: env.API_HOST, port: env.API_PORT }, "MaintIQ API listening");
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Shutting down");
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  server.close(async () => {
    await Promise.allSettled([disconnectPrisma(), redis.quit()]);
    process.exit(0);
  });
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => logger.error({ reason }, "Unhandled rejection"));
