import type { Role } from "@maintiq/contracts";
import { randomUUID } from "node:crypto";
import type {
  AuditLogInput,
  AuditLogRecord,
  AuthRepository,
  MembershipWithOrg,
  OrganizationRecord,
  OrgMemberRecord,
  SessionRecord,
  SessionWithUserAndMemberships,
  TokenKind,
  UserRecord,
  VerificationTokenRecord,
} from "../../src/modules/auth/auth.repository.js";

export class InMemoryAuthRepository implements AuthRepository {
  readonly users = new Map<string, UserRecord>();
  readonly orgs = new Map<string, OrganizationRecord>();
  readonly memberships = new Map<string, MembershipWithOrg>();
  readonly sessions = new Map<string, SessionRecord>();
  readonly tokens = new Map<string, VerificationTokenRecord>();
  readonly auditLogs: AuditLogRecord[] = [];

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    for (const u of this.users.values()) {
      if (u.email === email) return { ...u };
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const u = this.users.get(id);
    return u ? { ...u } : null;
  }

  async registerUserWithOrganization(input: {
    email: string;
    fullName: string;
    passwordHash: string;
    organizationName: string;
    organizationSlug: string;
    verificationTokenHash: string;
    verificationExpiresAt: Date;
  }): Promise<{ user: UserRecord; organization: OrganizationRecord; membership: MembershipWithOrg }> {
    const now = new Date();
    const user: UserRecord = {
      id: randomUUID(),
      email: input.email,
      fullName: input.fullName,
      passwordHash: input.passwordHash,
      emailVerifiedAt: null,
      failedLoginCount: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    };
    const organization: OrganizationRecord = {
      id: randomUUID(),
      name: input.organizationName,
      slug: input.organizationSlug,
      createdAt: now,
      updatedAt: now,
    };
    const membership: MembershipWithOrg = {
      id: randomUUID(),
      organizationId: organization.id,
      userId: user.id,
      role: "ADMIN",
      createdAt: now,
      updatedAt: now,
      organization,
    };
    const token: VerificationTokenRecord = {
      id: randomUUID(),
      userId: user.id,
      type: "EMAIL_VERIFICATION",
      tokenHash: input.verificationTokenHash,
      expiresAt: input.verificationExpiresAt,
      consumedAt: null,
      createdAt: now,
    };
    this.users.set(user.id, user);
    this.orgs.set(organization.id, organization);
    this.memberships.set(membership.id, membership);
    this.tokens.set(token.id, token);
    return { user: { ...user }, organization: { ...organization }, membership: { ...membership } };
  }

  async recordFailedLogin(userId: string, failedLoginCount: number, lockedUntil: Date | null): Promise<void> {
    const user = this.users.get(userId);
    if (!user) return;
    user.failedLoginCount = failedLoginCount;
    user.lockedUntil = lockedUntil;
  }

  async resetFailedLogin(userId: string): Promise<void> {
    const user = this.users.get(userId);
    if (!user) return;
    user.failedLoginCount = 0;
    user.lockedUntil = null;
  }

  async updateUserFullName(userId: string, fullName: string): Promise<UserRecord> {
    const user = this.users.get(userId)!;
    user.fullName = fullName;
    user.updatedAt = new Date();
    return { ...user };
  }

  async createVerificationToken(input: {
    userId: string;
    type: TokenKind;
    tokenHash: string;
    expiresAt: Date;
    invalidateExisting?: boolean;
  }): Promise<VerificationTokenRecord> {
    const now = new Date();
    if (input.invalidateExisting) {
      for (const t of this.tokens.values()) {
        if (t.userId === input.userId && t.type === input.type && !t.consumedAt) {
          t.consumedAt = now;
        }
      }
    }
    const token: VerificationTokenRecord = {
      id: randomUUID(),
      userId: input.userId,
      type: input.type,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      consumedAt: null,
      createdAt: now,
    };
    this.tokens.set(token.id, token);
    return { ...token };
  }

  async consumeEmailVerificationToken(tokenHash: string, now: Date): Promise<UserRecord | null> {
    for (const t of this.tokens.values()) {
      if (t.tokenHash === tokenHash) {
        if (t.type !== "EMAIL_VERIFICATION" || t.consumedAt || t.expiresAt <= now) return null;
        t.consumedAt = now;
        const user = this.users.get(t.userId);
        if (!user) return null;
        user.emailVerifiedAt = now;
        return { ...user };
      }
    }
    return null;
  }

  async findValidToken(tokenHash: string, type: TokenKind, now: Date): Promise<VerificationTokenRecord | null> {
    for (const t of this.tokens.values()) {
      if (t.tokenHash === tokenHash && t.type === type && !t.consumedAt && t.expiresAt > now) {
        return { ...t };
      }
    }
    return null;
  }

  async resetPasswordWithToken(input: {
    tokenId: string;
    userId: string;
    newPasswordHash: string;
    now: Date;
  }): Promise<void> {
    const token = this.tokens.get(input.tokenId);
    if (token) token.consumedAt = input.now;
    const user = this.users.get(input.userId);
    if (user) {
      user.passwordHash = input.newPasswordHash;
      user.failedLoginCount = 0;
      user.lockedUntil = null;
    }
    for (const s of this.sessions.values()) {
      if (s.userId === input.userId && !s.revokedAt) {
        s.revokedAt = input.now;
      }
    }
  }

  async listMembershipsForUser(userId: string): Promise<MembershipWithOrg[]> {
    return [...this.memberships.values()]
      .filter((m) => m.userId === userId)
      .map((m) => ({ ...m, organization: { ...this.orgs.get(m.organizationId)! } }));
  }

  async findMembershipById(membershipId: string): Promise<MembershipWithOrg | null> {
    const m = this.memberships.get(membershipId);
    return m ? { ...m, organization: { ...this.orgs.get(m.organizationId)! } } : null;
  }

  async findMembershipByUserAndOrg(userId: string, organizationId: string): Promise<MembershipWithOrg | null> {
    for (const m of this.memberships.values()) {
      if (m.userId === userId && m.organizationId === organizationId) {
        return { ...m, organization: { ...this.orgs.get(m.organizationId)! } };
      }
    }
    return null;
  }

  async findOrganizationById(organizationId: string): Promise<OrganizationRecord | null> {
    const org = this.orgs.get(organizationId);
    return org ? { ...org } : null;
  }

  async createOrganizationMembership(input: {
    organizationId: string;
    userId: string;
    role: Role;
  }): Promise<OrgMemberRecord> {
    const now = new Date();
    const org = this.orgs.get(input.organizationId)!;
    const user = this.users.get(input.userId)!;
    const membership: MembershipWithOrg = {
      id: randomUUID(),
      organizationId: input.organizationId,
      userId: input.userId,
      role: input.role,
      createdAt: now,
      updatedAt: now,
      organization: org,
    };
    this.memberships.set(membership.id, membership);
    return {
      membershipId: membership.id,
      userId: user.id,
      organizationId: input.organizationId,
      email: user.email,
      fullName: user.fullName,
      emailVerifiedAt: user.emailVerifiedAt,
      role: membership.role,
      createdAt: now,
    };
  }

  async listOrganizationMembers(organizationId: string): Promise<OrgMemberRecord[]> {
    const result: OrgMemberRecord[] = [];
    for (const m of this.memberships.values()) {
      if (m.organizationId === organizationId) {
        const u = this.users.get(m.userId)!;
        result.push({
          membershipId: m.id,
          userId: m.userId,
          organizationId: m.organizationId,
          email: u.email,
          fullName: u.fullName,
          emailVerifiedAt: u.emailVerifiedAt,
          role: m.role,
          createdAt: m.createdAt,
        });
      }
    }
    return result;
  }

  async updateMembershipRole(membershipId: string, organizationId: string, role: Role): Promise<OrgMemberRecord | null> {
    const m = this.memberships.get(membershipId);
    if (!m || m.organizationId !== organizationId) return null;
    m.role = role;
    m.updatedAt = new Date();
    const u = this.users.get(m.userId)!;
    return {
      membershipId: m.id,
      userId: m.userId,
      organizationId: m.organizationId,
      email: u.email,
      fullName: u.fullName,
      emailVerifiedAt: u.emailVerifiedAt,
      role: m.role,
      createdAt: m.createdAt,
    };
  }

  async countOrganizationAdmins(organizationId: string): Promise<number> {
    let count = 0;
    for (const m of this.memberships.values()) {
      if (m.organizationId === organizationId && m.role === "ADMIN") count++;
    }
    return count;
  }

  async createSession(input: {
    userId: string;
    organizationId: string;
    tokenHash: string;
    csrfTokenHash: string;
    expiresAt: Date;
    maxExpiresAt: Date;
    ipAddress: string | null;
    userAgent: string | null;
  }): Promise<SessionRecord> {
    const now = new Date();
    const session: SessionRecord = {
      id: randomUUID(),
      ...input,
      lastActivityAt: now,
      revokedAt: null,
      createdAt: now,
    };
    this.sessions.set(session.id, session);
    return { ...session };
  }

  async findSessionWithUser(tokenHash: string): Promise<SessionWithUserAndMemberships | null> {
    for (const s of this.sessions.values()) {
      if (s.tokenHash === tokenHash) {
        const user = this.users.get(s.userId);
        if (!user) return null;
        const memberships = await this.listMembershipsForUser(user.id);
        return { session: { ...s }, user: { ...user }, memberships };
      }
    }
    return null;
  }

  async renewSession(sessionId: string, expiresAt: Date, lastActivityAt: Date): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (!s) return;
    s.expiresAt = expiresAt;
    s.lastActivityAt = lastActivityAt;
  }

  async updateSessionOrganization(sessionId: string, userId: string, organizationId: string): Promise<SessionRecord | null> {
    const s = this.sessions.get(sessionId);
    if (!s || s.userId !== userId || s.revokedAt) return null;
    s.organizationId = organizationId;
    return { ...s };
  }

  async listSessionsForUser(userId: string, now: Date): Promise<SessionRecord[]> {
    return [...this.sessions.values()]
      .filter((s) => s.userId === userId && !s.revokedAt && s.expiresAt > now && s.maxExpiresAt > now)
      .map((s) => ({ ...s }));
  }

  async revokeSessionByTokenHash(tokenHash: string, now: Date): Promise<SessionRecord | null> {
    for (const s of this.sessions.values()) {
      if (s.tokenHash === tokenHash) {
        if (!s.revokedAt) s.revokedAt = now;
        return { ...s };
      }
    }
    return null;
  }

  async revokeSessionByIdForUser(sessionId: string, userId: string, now: Date): Promise<SessionRecord | null> {
    const s = this.sessions.get(sessionId);
    if (!s || s.userId !== userId) return null;
    if (!s.revokedAt) s.revokedAt = now;
    return { ...s };
  }

  async revokeAllUserSessions(userId: string, now: Date, exceptSessionId?: string): Promise<void> {
    for (const s of this.sessions.values()) {
      if (s.userId === userId && !s.revokedAt && s.id !== exceptSessionId) {
        s.revokedAt = now;
      }
    }
  }

  async createAuditLog(input: AuditLogInput): Promise<void> {
    this.auditLogs.unshift({
      id: randomUUID(),
      organizationId: input.organizationId ?? null,
      userId: input.userId ?? null,
      sessionId: input.sessionId ?? null,
      action: input.action,
      resourceType: input.resourceType ?? null,
      resourceId: input.resourceId ?? null,
      outcome: input.outcome,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      requestId: input.requestId ?? null,
      metadata: input.metadata ?? null,
      createdAt: new Date(),
    });
  }

  async listAuditLogsForOrganization(organizationId: string, limit = 50): Promise<AuditLogRecord[]> {
    return this.auditLogs.filter((l) => l.organizationId === organizationId).slice(0, limit);
  }
}
