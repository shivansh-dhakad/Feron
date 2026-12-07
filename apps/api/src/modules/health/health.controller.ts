import type { Request, Response } from "express";
import { sendSuccess } from "../../lib/respond.js";
import type { HealthService } from "./health.service.js";

export class HealthController {
  constructor(private readonly service: HealthService) {}

  live = (_req: Request, res: Response): void => {
    sendSuccess(res, this.service.liveness());
  };

  /** 200 when every dependency is up, 503 otherwise. The body is always the readiness report. */
  ready = async (_req: Request, res: Response): Promise<void> => {
    const report = await this.service.readiness();
    sendSuccess(res, report, report.status === "ready" ? 200 : 503);
  };
}
