import {
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  RegisterRequestSchema,
  ResendVerificationRequestSchema,
  ResetPasswordRequestSchema,
  SwitchOrganizationRequestSchema,
  UpdateProfileRequestSchema,
  VerifyEmailRequestSchema,
} from "@maintiq/contracts";
import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../lib/errors.js";
import { sendSuccess } from "../../lib/respond.js";
import { extractRequestContext, getAuthContext } from "../../middleware/authenticate.js";
import type { AuthService } from "./auth.service.js";
import {
  clearAuthCookies,
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  setCsrfCookie,
  setSessionCookie,
  type CookieConfig,
} from "./cookies.js";
import { generateOpaqueToken } from "./tokens.js";
import { DEMO_LOGIN_ACCOUNT_KEYS } from "./demo-accounts.js";

function parseBody<S extends z.ZodTypeAny>(schema: S, body: unknown): z.infer<S> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new AppError("VALIDATION_ERROR", result.error.issues[0]?.message ?? "Validation failed", result.error.issues);
  }
  return result.data;
}

const UuidParamSchema = z.string().uuid("Invalid session identifier");
const DemoLoginRequestSchema = z.object({ account: z.enum(DEMO_LOGIN_ACCOUNT_KEYS) }).strict();

export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly cookieConfig: CookieConfig,
    private readonly sessionTtlSeconds: number,
  ) {}

  csrf = (req: Request, res: Response): void => {
    const existing = typeof req.cookies?.[CSRF_COOKIE_NAME] === "string"
      ? (req.cookies[CSRF_COOKIE_NAME] as string)
      : undefined;
    const csrfToken = existing && existing.length >= 16 ? existing : generateOpaqueToken(24);
    setCsrfCookie(res, csrfToken, this.sessionTtlSeconds * 1000, this.cookieConfig);
    sendSuccess(res, { csrfToken });
  };

  register = async (req: Request, res: Response): Promise<void> => {
    const input = parseBody(RegisterRequestSchema, req.body);
    const data = await this.service.register(input, extractRequestContext(req, res));
    sendSuccess(res, data, 201);
  };

  verifyEmail = async (req: Request, res: Response): Promise<void> => {
    const input = parseBody(VerifyEmailRequestSchema, req.body);
    const data = await this.service.verifyEmail(input, extractRequestContext(req, res));
    sendSuccess(res, data);
  };

  resendVerification = async (req: Request, res: Response): Promise<void> => {
    const input = parseBody(ResendVerificationRequestSchema, req.body);
    const data = await this.service.resendVerification(input, extractRequestContext(req, res));
    sendSuccess(res, data);
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const input = parseBody(LoginRequestSchema, req.body);
    const result = await this.service.login(input, extractRequestContext(req, res));
    this.sendLoginResult(res, result);
  };

  demoLogin = async (req: Request, res: Response): Promise<void> => {
    const input = parseBody(DemoLoginRequestSchema, req.body);
    const result = await this.service.loginDemo(input.account, extractRequestContext(req, res));
    this.sendLoginResult(res, result);
  };

  me = async (req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    const cookieCsrf = typeof req.cookies?.[CSRF_COOKIE_NAME] === "string"
      ? (req.cookies[CSRF_COOKIE_NAME] as string)
      : "";
    const csrfValid = cookieCsrf && this.service.verifySessionCsrf(cookieCsrf, ctx.csrfTokenHash);
    sendSuccess(res, {
      ...ctx.auth,
      csrfToken: csrfValid ? cookieCsrf : ctx.auth.csrfToken,
    });
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    const rawToken = typeof req.cookies?.[SESSION_COOKIE_NAME] === "string"
      ? (req.cookies[SESSION_COOKIE_NAME] as string)
      : undefined;
    await this.service.logout(rawToken, extractRequestContext(req, res));
    clearAuthCookies(res, this.cookieConfig);
    sendSuccess(res, { message: "Signed out" });
  };

  listSessions = async (_req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    const sessions = await this.service.listSessions(ctx.auth.user.id, ctx.auth.session.id);
    sendSuccess(res, { sessions });
  };

  revokeSession = async (req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    const parsedId = UuidParamSchema.safeParse(req.params["sessionId"]);
    if (!parsedId.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid session identifier");
    }
    await this.service.revokeSession(
      ctx.auth.user.id,
      parsedId.data,
      ctx.auth.activeOrganization.organizationId,
      extractRequestContext(req, res),
    );
    if (parsedId.data === ctx.auth.session.id) {
      clearAuthCookies(res, this.cookieConfig);
    }
    sendSuccess(res, { message: "Session revoked" });
  };

  revokeOtherSessions = async (_req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    await this.service.revokeOtherSessions(
      ctx.auth.user.id,
      ctx.auth.session.id,
      ctx.auth.activeOrganization.organizationId,
      extractRequestContext(_req, res),
    );
    sendSuccess(res, { message: "All other sessions have been revoked" });
  };

  switchOrganization = async (req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    const input = parseBody(SwitchOrganizationRequestSchema, req.body);
    const csrfToken = req.header("x-csrf-token") ?? "";
    const auth = await this.service.switchOrganization(
      ctx.auth.user.id,
      ctx.auth.session.id,
      ctx.sessionTokenHash,
      input.organizationId,
      csrfToken,
      extractRequestContext(req, res),
    );
    sendSuccess(res, auth);
  };

  updateProfile = async (req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    const input = parseBody(UpdateProfileRequestSchema, req.body);
    const csrfToken = req.header("x-csrf-token") ?? "";
    const auth = await this.service.updateProfile(
      ctx.auth.user.id,
      ctx.auth.session.id,
      ctx.sessionTokenHash,
      ctx.auth.activeOrganization.organizationId,
      input,
      csrfToken,
      extractRequestContext(req, res),
    );
    sendSuccess(res, auth);
  };

  forgotPassword = async (req: Request, res: Response): Promise<void> => {
    const input = parseBody(ForgotPasswordRequestSchema, req.body);
    const data = await this.service.forgotPassword(input, extractRequestContext(req, res));
    sendSuccess(res, data);
  };

  resetPassword = async (req: Request, res: Response): Promise<void> => {
    const input = parseBody(ResetPasswordRequestSchema, req.body);
    const data = await this.service.resetPassword(input, extractRequestContext(req, res));
    clearAuthCookies(res, this.cookieConfig);
    sendSuccess(res, data);
  };

  private sendLoginResult(res: Response, result: Awaited<ReturnType<AuthService["login"]>>): void {
    const maxAgeMs = Math.max(0, result.sessionExpiresAt.getTime() - Date.now());
    setSessionCookie(res, result.sessionToken, result.sessionExpiresAt, this.cookieConfig);
    setCsrfCookie(res, result.auth.csrfToken, maxAgeMs, this.cookieConfig);
    sendSuccess(res, result.auth);
  }
}
