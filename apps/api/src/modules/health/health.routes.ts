import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import type { HealthController } from "./health.controller.js";

export function healthRoutes(controller: HealthController): Router {
  const router = Router();
  router.get("/live", controller.live);
  router.get("/ready", asyncHandler(controller.ready));
  return router;
}
