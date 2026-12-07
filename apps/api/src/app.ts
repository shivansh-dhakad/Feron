import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import type { Logger } from "pino";
import type { Env } from "./config/env.js";
import { errorHandler } from "./middleware/error-handler.js";
import { notFound } from "./middleware/not-found.js";
import { requestId } from "./middleware/request-id.js";
import { requestTimeout } from "./middleware/timeout.js";
import { HealthController } from "./modules/health/health.controller.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { HealthService } from "./modules/health/health.service.js";
import type { DependencyProbe } from "./modules/health/probes.js";

export const API_VERSION = "0.1.0";

export interface AppDeps {
  env: Pick<Env, "CORS_ORIGINS" | "REQUEST_TIMEOUT_MS" | "HEALTH_PROBE_TIMEOUT_MS">;
  logger: Logger;
  probes: DependencyProbe[];
}

/** Builds the Express app. All collaborators are injected so tests need no live services. */
export function createApp({ env, logger, probes }: AppDeps): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => String(res.locals["requestId"]),
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
      autoLogging: { ignore: (req) => req.url?.startsWith("/api/v1/health/live") ?? false },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use(requestTimeout(env.REQUEST_TIMEOUT_MS));

  const health = new HealthController(
    new HealthService({
      serviceName: "maintiq-api",
      version: API_VERSION,
      probes,
      probeTimeoutMs: env.HEALTH_PROBE_TIMEOUT_MS,
    }),
  );
  app.use("/api/v1/health", healthRoutes(health));

  app.use(notFound);
  app.use(errorHandler(logger));
  return app;
}
