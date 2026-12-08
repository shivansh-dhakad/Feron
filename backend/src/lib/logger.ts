import pino, { type Logger } from "pino";
import type { Env } from "../config/env.js";

export function createLogger(env: Pick<Env, "LOG_LEVEL" | "NODE_ENV">): Logger {
  return pino({
    level: env.LOG_LEVEL,
    base: { service: "maintiq-api" },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        "req.headers['x-csrf-token']",
        "res.headers['set-cookie']",
        "*.password",
        "*.newPassword",
        "*.passwordHash",
        "*.token",
        "*.csrfToken",
        "*.apiKey",
      ],
      censor: "[redacted]",
    },
    // Human-readable output only in development; JSON everywhere else.
    ...(env.NODE_ENV === "development"
      ? { transport: { target: "pino-pretty", options: { colorize: true, singleLine: true } } }
      : {}),
  });
}
export type { Logger };
