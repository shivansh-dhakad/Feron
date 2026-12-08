import type { CookieOptions, Response } from "express";

export const SESSION_COOKIE_NAME = "maintiq_session";
export const CSRF_COOKIE_NAME = "maintiq_csrf";

export interface CookieConfig {
  secure: boolean;
  domain?: string;
}

export function resolveCookieConfig(env: {
  NODE_ENV: "development" | "test" | "production";
  COOKIE_SECURE?: boolean;
  COOKIE_DOMAIN?: string;
}): CookieConfig {
  return {
    secure: env.COOKIE_SECURE ?? env.NODE_ENV === "production",
    domain: env.COOKIE_DOMAIN,
  };
}

function baseOptions(cfg: CookieConfig, maxAgeMs: number): CookieOptions {
  return {
    sameSite: "lax",
    path: "/",
    secure: cfg.secure,
    maxAge: maxAgeMs,
    ...(cfg.domain ? { domain: cfg.domain } : {}),
  };
}

export function setSessionCookie(res: Response, rawToken: string, expiresAt: Date, cfg: CookieConfig): void {
  const maxAgeMs = Math.max(0, expiresAt.getTime() - Date.now());
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    ...baseOptions(cfg, maxAgeMs),
    httpOnly: true,
  });
}

export function setCsrfCookie(res: Response, csrfToken: string, maxAgeMs: number, cfg: CookieConfig): void {
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...baseOptions(cfg, maxAgeMs),
    httpOnly: false,
  });
}

export function clearAuthCookies(res: Response, cfg: CookieConfig): void {
  const clearOpts: CookieOptions = {
    sameSite: "lax",
    path: "/",
    secure: cfg.secure,
    ...(cfg.domain ? { domain: cfg.domain } : {}),
  };
  res.clearCookie(SESSION_COOKIE_NAME, { ...clearOpts, httpOnly: true });
  res.clearCookie(CSRF_COOKIE_NAME, { ...clearOpts, httpOnly: false });
}
