import type { Response } from "express";
import type { ApiError, ApiSuccess, ErrorCode } from "@maintiq/contracts";

function meta(res: Response) {
  return {
    requestId: String(res.locals["requestId"] ?? "unknown"),
    timestamp: new Date().toISOString(),
  };
}

export function sendSuccess<T>(res: Response, data: T, status = 200): void {
  const body: ApiSuccess<T> = { success: true, data, meta: meta(res) };
  res.status(status).json(body);
}

export function sendError(
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
  details?: unknown,
): void {
  const body: ApiError = {
    success: false,
    error: { code, message, ...(details !== undefined ? { details } : {}) },
    meta: meta(res),
  };
  res.status(status).json(body);
}
