import {
  getPermissionsForRole,
  type AuthStateData,
  type ForgotPasswordRequest,
  type LoginRequest,
  type OrganizationMembershipSummary,
  type RegisterData,
  type RegisterRequest,
  type ResendVerificationRequest,
  type ResetPasswordRequest,
  type SessionInfo,
  type UpdateProfileRequest,
  type UserProfile,
  type VerifyEmailRequest,
} from "@maintiq/contracts";
import { randomBytes } from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type {
  AuthRepository,
  MembershipWithOrg,
  SessionRecord,
  UserRecord,
} from "./auth.repository.js";
import type { Mailer } from "./mailer.js";
import { assertPasswordPolicy, hashPassword, verifyPassword } from "./password.js";
import type { RateLimiter } from "./rate-limiter.js";
import type { CachedSessionRecord, SessionCache } from "./session-cache.js";
import { generateOpaqueToken, hashToken, safeEqualStrings } from "./tokens.js";
import {
  DEMO_LOGIN_ACCOUNTS,
  DEMO_ORGANIZATION_SLUG,
  type DemoLoginAccount,
} from "./demo-accounts.js";

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const ACCOUNT_LOCK_THRESHOLD = 5;
const ACCOUNT_LOCK_DURATION_MS = 15 * 60 * 1000;

export interface RequestContext {
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export interface AuthServiceConfig {
  allowDemoLogin: boolean;
  appPublicUrl: string;
  sessionTtlSeconds: number;
  sessionMaxLifetimeSeconds: number;
  sessionRenewThresholdSeconds: number;
  rateLimitWindowMs: number;
  rateLimitMaxAttempts: number;
  tokenPepper?: string;
}

export interface AuthenticatedSessionContext {
  auth: AuthStateData;
  sessionTokenHash: string;
  csrfTokenHash: string;
  renewedExpiresAt: Date | null;
}

function slugifyOrgName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = randomBytes(4).toString("hex");
  return `${base || "org"}-${suffix}`;
}

function toUserProfile(user: {
  id: string;
  email: string;
  fullName: string;
  emailVerifiedAt: Date | string | null;
  createdAt: Date | string;
}): UserProfile {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    emailVerified: Boolean(user.emailVerifiedAt),
    createdAt: typeof user.createdAt === "string" ? user.createdAt : user.createdAt.toISOString(),
  };
}

function toMembershipSummary(
  membership: {
    organizationId: string;
    organizationName?: string;
    organizationSlug?: string;
    organization?: { name: string; slug: string };
    role: MembershipWithOrg["role"];
  },
  activeOrgId: string,
): OrganizationMembershipSummary {
  const organizationName = membership.organization?.name ?? membership.organizationName ?? "";
  const organizationSlug = membership.organization?.slug ?? membership.organizationSlug ?? "";
  return {
    organizationId: membership.organizationId,
    organizationName,
    organizationSlug,
    role: membership.role,
    permissions: [...getPermissionsForRole(membership.role)],
    isActive: membership.organizationId === activeOrgId,
  };
}

function toSessionInfo(
  session: {
    id: string;
    expiresAt: Date | string;
    lastActivityAt: Date | string;
    createdAt: Date | string;
    ipAddress: string | null;
    userAgent: string | null;
  },
  isCurrent: boolean,
): SessionInfo {
  return {
    id: session.id,
    expiresAt: typeof session.expiresAt === "string" ? session.expiresAt : session.expiresAt.toISOString(),
    lastActivityAt: typeof session.lastActivityAt === "string" ? session.lastActivityAt : session.lastActivityAt.toISOString(),
    createdAt: typeof session.createdAt === "string" ? session.createdAt : session.createdAt.toISOString(),
    ipAddress: session.ipAddress,
    userAgent: session.userAgent,
    isCurrent,
  };
}

export class AuthService {
  constructor(
    private readonly repo: AuthRepository,
    private readonly rateLimiter: RateLimiter,
    private readonly sessionCache: SessionCache,
    private readonly mailer: Mailer,
    private readonly config: AuthServiceConfig,
    private readonly nowFn: () => Date = () => new Date(),
  ) {}

  private hash(raw: string): string {
    return hashToken(raw, this.config.tokenPepper);
  }

  private async enforceRateLimit(key: string, ctx: RequestContext, action: string): Promise<void> {
    const result = await this.rateLimiter.consume(
      key,
      this.config.rateLimitMaxAttempts,
      this.config.rateLimitWindowMs,
    );
    if (!result.allowed) {
      await this.repo.createAuditLog({
        action,
        outcome: "denied",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "rate_limited" },
      });
      throw new AppError("RATE_LIMITED", "Too many requests. Please wait before trying again.");
    }
  }

  async register(input: RegisterRequest, ctx: RequestContext): Promise<RegisterData> {
    await this.enforceRateLimit(`register:${ctx.ipAddress ?? "unknown"}`, ctx, "auth.register");
    assertPasswordPolicy(input.password, input.email);

    const existing = await this.repo.findUserByEmail(input.email);
    if (existing) {
      await this.repo.createAuditLog({
        action: "auth.register",
        outcome: "failure",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "duplicate_email" },
      });
      throw new AppError("CONFLICT", "An account with this email already exists");
    }

    const passwordHash = await hashPassword(input.password);
    const rawVerificationToken = generateOpaqueToken();
    const verificationTokenHash = this.hash(rawVerificationToken);
    const now = this.nowFn();
    const verificationExpiresAt = new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS);

    const created = await this.repo.registerUserWithOrganization({
      email: input.email,
      fullName: input.fullName,
      passwordHash,
      organizationName: input.organizationName,
      organizationSlug: slugifyOrgName(input.organizationName),
      verificationTokenHash,
      verificationExpiresAt,
    });

    const verifyUrl = `${this.config.appPublicUrl.replace(/\/$/, "")}/verify-email?token=${encodeURIComponent(rawVerificationToken)}`;
    await this.mailer.sendVerificationEmail(created.user.email, created.user.fullName, verifyUrl, rawVerificationToken);

    await this.repo.createAuditLog({
      organizationId: created.organization.id,
      userId: created.user.id,
      action: "auth.register",
      resourceType: "user",
      resourceId: created.user.id,
      outcome: "success",
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return {
      user: toUserProfile(created.user),
      organizationId: created.organization.id,
      organizationName: created.organization.name,
      requiresEmailVerification: true,
      message: "Account created. Check your email to verify your address before signing in.",
    };
  }

  async verifyEmail(input: VerifyEmailRequest, ctx: RequestContext): Promise<{ message: string }> {
    const tokenHash = this.hash(input.token);
    const user = await this.repo.consumeEmailVerificationToken(tokenHash, this.nowFn());
    if (!user) {
      await this.repo.createAuditLog({
        action: "auth.verify_email",
        outcome: "failure",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "invalid_or_expired_token" },
      });
      throw new AppError("VALIDATION_ERROR", "Email verification token is invalid or has expired");
    }

    await this.repo.createAuditLog({
      userId: user.id,
      action: "auth.verify_email",
      resourceType: "user",
      resourceId: user.id,
      outcome: "success",
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return { message: "Email address verified. You may now sign in." };
  }

  async resendVerification(input: ResendVerificationRequest, ctx: RequestContext): Promise<{ message: string }> {
    await this.enforceRateLimit(
      `resend:${ctx.ipAddress ?? "unknown"}:${input.email}`,
      ctx,
      "auth.resend_verification",
    );

    const user = await this.repo.findUserByEmail(input.email);
    if (user && !user.emailVerifiedAt) {
      const rawToken = generateOpaqueToken();
      await this.repo.createVerificationToken({
        userId: user.id,
        type: "EMAIL_VERIFICATION",
        tokenHash: this.hash(rawToken),
        expiresAt: new Date(this.nowFn().getTime() + EMAIL_VERIFICATION_TTL_MS),
        invalidateExisting: true,
      });
      const verifyUrl = `${this.config.appPublicUrl.replace(/\/$/, "")}/verify-email?token=${encodeURIComponent(rawToken)}`;
      await this.mailer.sendVerificationEmail(user.email, user.fullName, verifyUrl, rawToken);
      await this.repo.createAuditLog({
        userId: user.id,
        action: "auth.resend_verification",
        outcome: "success",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      });
    }

    return {
      message: "If an unverified account exists for that email address, a verification link has been sent.",
    };
  }

  async login(
    input: LoginRequest,
    ctx: RequestContext,
  ): Promise<{ auth: AuthStateData; sessionToken: string; sessionExpiresAt: Date }> {
    await this.enforceRateLimit(
      `login:${ctx.ipAddress ?? "unknown"}:${input.email}`,
      ctx,
      "auth.login",
    );

    const now = this.nowFn();
    const user = await this.repo.findUserByEmail(input.email);

    if (!user) {
      // Equalize response timing with Argon2id verification even when user does not exist.
      await verifyPassword(null, input.password);
      await this.repo.createAuditLog({
        action: "auth.login",
        outcome: "failure",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "invalid_credentials" },
      });
      throw new AppError("UNAUTHENTICATED", "Invalid email or password");
    }

    if (user.lockedUntil && user.lockedUntil > now) {
      await this.repo.createAuditLog({
        userId: user.id,
        action: "auth.login",
        outcome: "denied",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "account_locked" },
      });
      throw new AppError("RATE_LIMITED", "Account temporarily locked due to repeated failed sign-in attempts");
    }

    const passwordValid = await verifyPassword(user.passwordHash, input.password);
    if (!passwordValid) {
      const nextCount = user.failedLoginCount + 1;
      const lockedUntil =
        nextCount >= ACCOUNT_LOCK_THRESHOLD
          ? new Date(now.getTime() + ACCOUNT_LOCK_DURATION_MS)
          : null;
      await this.repo.recordFailedLogin(user.id, nextCount, lockedUntil);
      await this.repo.createAuditLog({
        userId: user.id,
        action: "auth.login",
        outcome: "failure",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "invalid_credentials", failedCount: nextCount },
      });
      throw new AppError("UNAUTHENTICATED", "Invalid email or password");
    }

    if (!user.emailVerifiedAt) {
      await this.repo.createAuditLog({
        userId: user.id,
        action: "auth.login",
        outcome: "denied",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "email_not_verified" },
      });
      throw new AppError("FORBIDDEN", "Please verify your email address before signing in", {
        reason: "EMAIL_NOT_VERIFIED",
      });
    }

    if (user.failedLoginCount > 0 || user.lockedUntil) {
      await this.repo.resetFailedLogin(user.id);
    }

    const memberships = await this.repo.listMembershipsForUser(user.id);
    if (memberships.length === 0) {
      throw new AppError("FORBIDDEN", "No organization memberships found for this account");
    }

    const activeMembership = input.organizationId
      ? memberships.find((m) => m.organizationId === input.organizationId)
      : memberships[0];

    if (!activeMembership) {
      await this.repo.createAuditLog({
        userId: user.id,
        action: "auth.login",
        outcome: "denied",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "organization_membership_denied", requestedOrgId: input.organizationId },
      });
      throw new AppError("FORBIDDEN", "You do not belong to the requested organization");
    }

    return this.createAuthenticatedSession(user, memberships, activeMembership, ctx, "auth.login", now);
  }

  async loginDemo(
    accountKey: DemoLoginAccount,
    ctx: RequestContext,
  ): Promise<{ auth: AuthStateData; sessionToken: string; sessionExpiresAt: Date }> {
    if (!this.config.allowDemoLogin) {
      throw new AppError("NOT_FOUND", "Not found");
    }

    await this.enforceRateLimit(`demo-login:${ctx.ipAddress ?? "unknown"}`, ctx, "auth.demo_login");

    const account = DEMO_LOGIN_ACCOUNTS[accountKey];
    const user = await this.repo.findUserByEmail(account.email);
    const memberships = user ? await this.repo.listMembershipsForUser(user.id) : [];
    const demoMembership = memberships[0];
    if (
      !user
      || !user.emailVerifiedAt
      || memberships.length !== 1
      || demoMembership?.organization.slug !== DEMO_ORGANIZATION_SLUG
      || demoMembership.role !== account.role
    ) {
      await this.repo.createAuditLog({
        action: "auth.demo_login",
        outcome: "failure",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "demo_account_unavailable", account: accountKey },
      });
      throw new AppError("UNAUTHENTICATED", "Demo account is unavailable. Seed local demo accounts first.");
    }

    if (user.failedLoginCount > 0 || user.lockedUntil) {
      await this.repo.resetFailedLogin(user.id);
    }

    return this.createAuthenticatedSession(user, memberships, demoMembership, ctx, "auth.demo_login", this.nowFn());
  }

  async authenticateSession(
    rawSessionToken: string,
    csrfHeaderToken?: string,
  ): Promise<AuthenticatedSessionContext> {
    const tokenHash = this.hash(rawSessionToken);
    const now = this.nowFn();

    const cached = await this.sessionCache.get(tokenHash);
    if (cached) {
      const expiresAt = new Date(cached.expiresAt);
      const maxExpiresAt = new Date(cached.maxExpiresAt);
      if (expiresAt <= now || maxExpiresAt <= now) {
        await this.sessionCache.invalidateToken(tokenHash);
        throw new AppError("UNAUTHENTICATED", "Session has expired");
      }

      const activeMembership =
        cached.memberships.find((m) => m.organizationId === cached.organizationId) ??
        cached.memberships[0];
      if (!activeMembership) {
        await this.sessionCache.invalidateToken(tokenHash);
        throw new AppError("FORBIDDEN", "No active organization membership");
      }

      const renewedExpiresAt = await this.maybeRenewSession(
        cached.sessionId,
        tokenHash,
        expiresAt,
        maxExpiresAt,
        now,
        cached,
      );

      const effectiveExpiresAt = renewedExpiresAt ?? expiresAt;
      return {
        auth: {
          user: toUserProfile(cached.user),
          activeOrganization: toMembershipSummary(activeMembership, activeMembership.organizationId),
          memberships: cached.memberships.map((m) => toMembershipSummary(m, activeMembership.organizationId)),
          session: toSessionInfo({ ...cached, id: cached.sessionId, expiresAt: effectiveExpiresAt }, true),
          csrfToken: csrfHeaderToken ?? "",
        },
        sessionTokenHash: tokenHash,
        csrfTokenHash: cached.csrfTokenHash,
        renewedExpiresAt,
      };
    }

    const record = await this.repo.findSessionWithUser(tokenHash);
    if (!record) {
      throw new AppError("UNAUTHENTICATED", "Authentication required");
    }

    const { session, user, memberships } = record;
    if (session.revokedAt || session.expiresAt <= now || session.maxExpiresAt <= now) {
      await this.sessionCache.invalidateToken(tokenHash);
      throw new AppError("UNAUTHENTICATED", "Session has expired or been revoked");
    }

    const activeMembership =
      memberships.find((m) => m.organizationId === session.organizationId) ?? memberships[0];
    if (!activeMembership) {
      throw new AppError("FORBIDDEN", "No organization memberships found for this account");
    }

    const renewedExpiresAt = await this.maybeRenewSession(
      session.id,
      tokenHash,
      session.expiresAt,
      session.maxExpiresAt,
      now,
      undefined,
      session,
      user,
      memberships,
    );

    const effectiveSession = renewedExpiresAt
      ? { ...session, expiresAt: renewedExpiresAt, lastActivityAt: now }
      : session;

    if (!renewedExpiresAt) {
      await this.cacheSession(tokenHash, effectiveSession, user, memberships);
    }

    return {
      auth: this.buildAuthState(
        user,
        memberships,
        activeMembership.organizationId,
        effectiveSession,
        csrfHeaderToken ?? "",
      ),
      sessionTokenHash: tokenHash,
      csrfTokenHash: session.csrfTokenHash,
      renewedExpiresAt,
    };
  }

  verifySessionCsrf(csrfHeader: string | undefined, expectedCsrfTokenHash: string): boolean {
    if (!csrfHeader) return false;
    return safeEqualStrings(this.hash(csrfHeader), expectedCsrfTokenHash);
  }

  async logout(rawSessionToken: string | undefined, ctx: RequestContext): Promise<void> {
    if (!rawSessionToken) return;
    const tokenHash = this.hash(rawSessionToken);
    const revoked = await this.repo.revokeSessionByTokenHash(tokenHash, this.nowFn());
    await this.sessionCache.invalidateToken(tokenHash);
    if (revoked) {
      await this.repo.createAuditLog({
        organizationId: revoked.organizationId,
        userId: revoked.userId,
        sessionId: revoked.id,
        action: "auth.logout",
        resourceType: "session",
        resourceId: revoked.id,
        outcome: "success",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      });
    }
  }

  async listSessions(userId: string, currentSessionId: string): Promise<SessionInfo[]> {
    const sessions = await this.repo.listSessionsForUser(userId, this.nowFn());
    return sessions.map((s) => toSessionInfo(s, s.id === currentSessionId));
  }

  async revokeSession(userId: string, sessionId: string, organizationId: string, ctx: RequestContext): Promise<void> {
    const revoked = await this.repo.revokeSessionByIdForUser(sessionId, userId, this.nowFn());
    if (!revoked) {
      await this.repo.createAuditLog({
        organizationId,
        userId,
        action: "auth.session_revoke",
        resourceType: "session",
        resourceId: sessionId,
        outcome: "denied",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "session_not_owned_or_missing" },
      });
      throw new AppError("NOT_FOUND", "Session not found");
    }

    await this.sessionCache.invalidateToken(revoked.tokenHash);
    await this.repo.createAuditLog({
      organizationId,
      userId,
      sessionId: revoked.id,
      action: "auth.session_revoke",
      resourceType: "session",
      resourceId: revoked.id,
      outcome: "success",
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });
  }

  async revokeOtherSessions(
    userId: string,
    currentSessionId: string,
    organizationId: string,
    ctx: RequestContext,
  ): Promise<void> {
    await this.repo.revokeAllUserSessions(userId, this.nowFn(), currentSessionId);
    await this.sessionCache.invalidateUser(userId);
    await this.repo.createAuditLog({
      organizationId,
      userId,
      sessionId: currentSessionId,
      action: "auth.sessions_revoke_others",
      outcome: "success",
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });
  }

  async switchOrganization(
    userId: string,
    sessionId: string,
    sessionTokenHash: string,
    targetOrganizationId: string,
    csrfToken: string,
    ctx: RequestContext,
  ): Promise<AuthStateData> {
    const membership = await this.repo.findMembershipByUserAndOrg(userId, targetOrganizationId);
    if (!membership) {
      await this.repo.createAuditLog({
        userId,
        sessionId,
        action: "auth.switch_organization",
        resourceType: "organization",
        resourceId: targetOrganizationId,
        outcome: "denied",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "not_a_member" },
      });
      throw new AppError("FORBIDDEN", "You do not have access to the requested organization");
    }

    const updated = await this.repo.updateSessionOrganization(sessionId, userId, targetOrganizationId);
    if (!updated) {
      throw new AppError("UNAUTHENTICATED", "Session is no longer active");
    }

    await this.sessionCache.invalidateToken(sessionTokenHash);

    const user = await this.repo.findUserById(userId);
    if (!user) throw new AppError("UNAUTHENTICATED", "User not found");
    const memberships = await this.repo.listMembershipsForUser(userId);
    await this.cacheSession(sessionTokenHash, updated, user, memberships);

    await this.repo.createAuditLog({
      organizationId: targetOrganizationId,
      userId,
      sessionId,
      action: "auth.switch_organization",
      resourceType: "organization",
      resourceId: targetOrganizationId,
      outcome: "success",
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return this.buildAuthState(user, memberships, targetOrganizationId, updated, csrfToken);
  }

  async updateProfile(
    userId: string,
    sessionId: string,
    sessionTokenHash: string,
    organizationId: string,
    input: UpdateProfileRequest,
    csrfToken: string,
    ctx: RequestContext,
  ): Promise<AuthStateData> {
    const user = await this.repo.updateUserFullName(userId, input.fullName);
    await this.sessionCache.invalidateUser(userId);

    const record = await this.repo.findSessionWithUser(sessionTokenHash);
    if (!record) throw new AppError("UNAUTHENTICATED", "Session is no longer active");

    await this.cacheSession(sessionTokenHash, record.session, user, record.memberships);

    await this.repo.createAuditLog({
      organizationId,
      userId,
      sessionId,
      action: "auth.update_profile",
      resourceType: "user",
      resourceId: userId,
      outcome: "success",
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return this.buildAuthState(user, record.memberships, organizationId, record.session, csrfToken);
  }

  async forgotPassword(input: ForgotPasswordRequest, ctx: RequestContext): Promise<{ message: string }> {
    await this.enforceRateLimit(
      `forgot:${ctx.ipAddress ?? "unknown"}:${input.email}`,
      ctx,
      "auth.forgot_password",
    );

    const user = await this.repo.findUserByEmail(input.email);
    if (user) {
      const rawToken = generateOpaqueToken(32);
      await this.repo.createVerificationToken({
        userId: user.id,
        type: "PASSWORD_RESET",
        tokenHash: this.hash(rawToken),
        expiresAt: new Date(this.nowFn().getTime() + PASSWORD_RESET_TTL_MS),
        invalidateExisting: true,
      });
      const resetUrl = `${this.config.appPublicUrl.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(rawToken)}`;
      await this.mailer.sendPasswordResetEmail(user.email, user.fullName, resetUrl, rawToken);
      await this.repo.createAuditLog({
        userId: user.id,
        action: "auth.forgot_password",
        resourceType: "user",
        resourceId: user.id,
        outcome: "success",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      });
    }

    return {
      message: "If an account exists for that email address, password reset instructions have been sent.",
    };
  }

  async resetPassword(input: ResetPasswordRequest, ctx: RequestContext): Promise<{ message: string }> {
    const now = this.nowFn();
    const tokenRecord = await this.repo.findValidToken(this.hash(input.token), "PASSWORD_RESET", now);
    if (!tokenRecord) {
      await this.repo.createAuditLog({
        action: "auth.reset_password",
        outcome: "failure",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "invalid_or_expired_token" },
      });
      throw new AppError("VALIDATION_ERROR", "Password reset token is invalid or has expired");
    }

    const user = await this.repo.findUserById(tokenRecord.userId);
    assertPasswordPolicy(input.newPassword, user?.email);

    const newPasswordHash = await hashPassword(input.newPassword);
    await this.repo.resetPasswordWithToken({
      tokenId: tokenRecord.id,
      userId: tokenRecord.userId,
      newPasswordHash,
      now,
    });
    await this.sessionCache.invalidateUser(tokenRecord.userId);

    await this.repo.createAuditLog({
      userId: tokenRecord.userId,
      action: "auth.reset_password",
      resourceType: "user",
      resourceId: tokenRecord.userId,
      outcome: "success",
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return { message: "Password updated. All existing sessions have been signed out." };
  }

  private async createAuthenticatedSession(
    user: UserRecord,
    memberships: MembershipWithOrg[],
    activeMembership: MembershipWithOrg,
    ctx: RequestContext,
    action: "auth.login" | "auth.demo_login",
    now: Date,
  ): Promise<{ auth: AuthStateData; sessionToken: string; sessionExpiresAt: Date }> {
    const rawSessionToken = generateOpaqueToken(32);
    const rawCsrfToken = generateOpaqueToken(24);
    const sessionTokenHash = this.hash(rawSessionToken);
    const csrfTokenHash = this.hash(rawCsrfToken);
    const expiresAt = new Date(now.getTime() + this.config.sessionTtlSeconds * 1000);
    const maxExpiresAt = new Date(now.getTime() + this.config.sessionMaxLifetimeSeconds * 1000);
    const session = await this.repo.createSession({
      userId: user.id,
      organizationId: activeMembership.organizationId,
      tokenHash: sessionTokenHash,
      csrfTokenHash,
      expiresAt,
      maxExpiresAt,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    await this.cacheSession(sessionTokenHash, session, user, memberships);
    await this.repo.createAuditLog({
      organizationId: activeMembership.organizationId,
      userId: user.id,
      sessionId: session.id,
      action,
      resourceType: "session",
      resourceId: session.id,
      outcome: "success",
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return {
      auth: this.buildAuthState(user, memberships, activeMembership.organizationId, session, rawCsrfToken),
      sessionToken: rawSessionToken,
      sessionExpiresAt: expiresAt,
    };
  }

  private async maybeRenewSession(
    sessionId: string,
    tokenHash: string,
    expiresAt: Date,
    maxExpiresAt: Date,
    now: Date,
    cached?: CachedSessionRecord,
    dbSession?: SessionRecord,
    user?: UserRecord,
    memberships?: MembershipWithOrg[],
  ): Promise<Date | null> {
    const remainingMs = expiresAt.getTime() - now.getTime();
    if (remainingMs > this.config.sessionRenewThresholdSeconds * 1000) {
      return null;
    }

    const candidateMs = now.getTime() + this.config.sessionTtlSeconds * 1000;
    const renewedMs = Math.min(candidateMs, maxExpiresAt.getTime());
    if (renewedMs <= expiresAt.getTime()) {
      return null;
    }

    const renewedAt = new Date(renewedMs);
    await this.repo.renewSession(sessionId, renewedAt, now);

    const ttlSeconds = Math.max(1, Math.floor((renewedAt.getTime() - now.getTime()) / 1000));
    if (cached) {
      await this.sessionCache.set(
        tokenHash,
        {
          ...cached,
          expiresAt: renewedAt.toISOString(),
          lastActivityAt: now.toISOString(),
        },
        ttlSeconds,
      );
    } else if (dbSession && user && memberships) {
      await this.cacheSession(tokenHash, { ...dbSession, expiresAt: renewedAt, lastActivityAt: now }, user, memberships);
    }

    return renewedAt;
  }

  private async cacheSession(
    tokenHash: string,
    session: SessionRecord,
    user: UserRecord,
    memberships: MembershipWithOrg[],
  ): Promise<void> {
    const now = this.nowFn();
    const ttlSeconds = Math.max(0, Math.floor((session.expiresAt.getTime() - now.getTime()) / 1000));
    if (ttlSeconds <= 0) return;
    await this.sessionCache.set(
      tokenHash,
      {
        sessionId: session.id,
        userId: user.id,
        organizationId: session.organizationId,
        csrfTokenHash: session.csrfTokenHash,
        expiresAt: session.expiresAt.toISOString(),
        maxExpiresAt: session.maxExpiresAt.toISOString(),
        lastActivityAt: session.lastActivityAt.toISOString(),
        createdAt: session.createdAt.toISOString(),
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
          createdAt: user.createdAt.toISOString(),
        },
        memberships: memberships.map((m) => ({
          organizationId: m.organizationId,
          organizationName: m.organization.name,
          organizationSlug: m.organization.slug,
          role: m.role,
        })),
      },
      ttlSeconds,
    );
  }

  private buildAuthState(
    user: UserRecord,
    memberships: MembershipWithOrg[],
    activeOrgId: string,
    session: SessionRecord,
    csrfToken: string,
  ): AuthStateData {
    const active = memberships.find((m) => m.organizationId === activeOrgId) ?? memberships[0]!;
    return {
      user: toUserProfile(user),
      activeOrganization: toMembershipSummary(active, activeOrgId),
      memberships: memberships.map((m) => toMembershipSummary(m, activeOrgId)),
      session: toSessionInfo(session, true),
      csrfToken,
    };
  }
}
