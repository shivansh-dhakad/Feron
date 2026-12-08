import type { RequestHandler } from "express";
import { AppError } from "../lib/errors.js";

/** Fails a request that has not completed within `ms`. */
export const requestTimeout =
  (ms: number, investigationTimeoutMs = ms): RequestHandler =>
  (req, res, next) => {
    const isInvestigationRun = req.method === "POST" && /^\/api\/v1\/investigations\/[^/]+\/investigate$/.test(req.path);
    const timeoutMs = isInvestigationRun ? investigationTimeoutMs : ms;
    const timer = setTimeout(() => {
      if (!res.headersSent) next(new AppError("UPSTREAM_TIMEOUT", "Request timed out"));
    }, timeoutMs);
    res.on("close", () => clearTimeout(timer));
    next();
  };
