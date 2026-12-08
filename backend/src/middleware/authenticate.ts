import type { Request, RequestHandler, Response } from "express";
import { AppError } from "../lib/errors.js";
import type { AuthService, AuthenticatedSessionContext, RequestContext } from "../modules/auth/auth.service.js";
import {
  clearAuthCookies,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  type CookieConfig,
} from "../modules/auth/cookies.js";
import { asyncHandler } from "./async-handler.js";

export function extractRequestContext(req: Request, res: Response): RequestContext {
  return {
    ipAddress: req.ip ?? req.socket?.remoteAddress ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: typeof res.locals["requestId"] === "string" ? res.locals["requestId"] : null,
  };
}

export function getAuthContext(res: Response): AuthenticatedSessionContext {
  const ctx = res.locals["authContext"] as AuthenticatedSessionContext | undefined;
  if (!ctx) {
    throw new AppError("UNAUTHENTICATED", "Authentication required");
  }
  return ctx;
}

export function authenticate(authService: AuthService, cookieConfig: CookieConfig): RequestHandler {
  return asyncHandler(async (req, res, next) => {
    const rawToken = typeof req.cookies?.[SESSION_COOKIE_NAME] === "string"
      ? (req.cookies[SESSION_COOKIE_NAME] as string)
      : undefined;

    if (!rawToken) {
      throw new AppError("UNAUTHENTICATED", "Authentication required");
    }

    const csrfHeader = req.header("x-csrf-token");
    try {
      const ctx = await authService.authenticateSession(rawToken, csrfHeader);
      if (ctx.renewedExpiresAt) {
        setSessionCookie(res, rawToken, ctx.renewedExpiresAt, cookieConfig);
      }
      res.locals["authContext"] = ctx;
      next();
    } catch (err) {
      if (err instanceof AppError && err.code === "UNAUTHENTICATED") {
        clearAuthCookies(res, cookieConfig);
      }
      throw err;
    }
  });
}
