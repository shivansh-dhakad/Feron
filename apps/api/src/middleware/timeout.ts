import type { RequestHandler } from "express";
import { AppError } from "../lib/errors.js";

/** Fails a request that has not completed within `ms`. */
export const requestTimeout =
  (ms: number): RequestHandler =>
  (_req, res, next) => {
    const timer = setTimeout(() => {
      if (!res.headersSent) next(new AppError("UPSTREAM_TIMEOUT", "Request timed out"));
    }, ms);
    res.on("close", () => clearTimeout(timer));
    next();
  };
