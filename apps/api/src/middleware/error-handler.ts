import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import type { Logger } from "pino";
import { AppError } from "../lib/errors.js";
import { sendError } from "../lib/respond.js";

/** Centralized error handler: the only place errors become HTTP responses. */
export const errorHandler =
  (logger: Logger): ErrorRequestHandler =>
  (err, req, res, next) => {
    if (res.headersSent) return next(err);
    const requestId = res.locals["requestId"];

    if (err instanceof AppError) {
      logger.warn({ requestId, code: err.code, path: req.path }, err.message);
      return sendError(res, err.status, err.code, err.message, err.details);
    }
    if (err instanceof ZodError) {
      return sendError(res, 400, "VALIDATION_ERROR", "Request validation failed", err.flatten());
    }
    const type = (err as { type?: string }).type;
    if (type === "entity.too.large") {
      return sendError(res, 413, "PAYLOAD_TOO_LARGE", "Request body is too large");
    }
    if (type === "entity.parse.failed") {
      return sendError(res, 400, "VALIDATION_ERROR", "Malformed JSON body");
    }

    // Unknown failure: log full detail, return nothing sensitive.
    logger.error({ requestId, err }, "Unhandled error");
    return sendError(res, 500, "INTERNAL_ERROR", "An unexpected error occurred");
  };
