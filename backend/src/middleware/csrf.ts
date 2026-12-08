import type { RequestHandler } from "express";
import { AppError } from "../lib/errors.js";
import type { AuthService, AuthenticatedSessionContext } from "../modules/auth/auth.service.js";
import { CSRF_COOKIE_NAME } from "../modules/auth/cookies.js";
import { safeEqualStrings } from "../modules/auth/tokens.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function requireCsrf(authService: AuthService): RequestHandler {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const headerToken = req.header("x-csrf-token");
    const cookieToken = typeof req.cookies?.[CSRF_COOKIE_NAME] === "string"
      ? (req.cookies[CSRF_COOKIE_NAME] as string)
      : undefined;

    if (!headerToken || !cookieToken || !safeEqualStrings(headerToken, cookieToken)) {
      next(new AppError("FORBIDDEN", "Invalid or missing CSRF token"));
      return;
    }

    const authCtx = res.locals["authContext"] as AuthenticatedSessionContext | undefined;
    if (authCtx && !authService.verifySessionCsrf(headerToken, authCtx.csrfTokenHash)) {
      next(new AppError("FORBIDDEN", "CSRF token does not match the active session"));
      return;
    }

    next();
  };
}
