import { Prisma, type PrismaClient } from "@prisma/client";
import type { Role } from "@maintiq/contracts";

export type TokenKind = "EMAIL_VERIFICATION" | "PASSWORD_RESET";

export interface UserRecord {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  emailVerifiedAt: Date | null;
  failedLoginCount: number;
  lockedUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MembershipWithOrg {
  id: string;
  organizationId: string;
  userId: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
  organization: OrganizationRecord;
}

export interface OrgMemberRecord {
  membershipId: string;
  userId: string;
  organizationId: string;
  email: string;
  fullName: string;
  emailVerifiedAt: Date | null;
  role: Role;
  createdAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  organizationId: string;
  tokenHash: string;
  csrfTokenHash: string;
  expiresAt: Date;
  maxExpiresAt: Date;
  lastActivityAt: Date;
  revokedAt: Date | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
}

export interface SessionWithUserAndMemberships {
  session: SessionRecord;
  user: UserRecord;
  memberships: MembershipWithOrg[];
}

export interface VerificationTokenRecord {
  id: string;
  userId: string;
  type: TokenKind;
  tokenHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

export interface AuditLogInput {
  organizationId?: string | null;
  userId?: string | null;
  sessionId?: string | null;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  outcome: "success" | "failure" | "denied";
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface AuditLogRecord {
  id: string;
  organizationId: string | null;
  userId: string | null;
  sessionId: string | null;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  outcome: string;
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  registerUserWithOrganization(input: {
    email: string;
    fullName: string;
    passwordHash: string;
    organizationName: string;
    organizationSlug: string;
    verificationTokenHash: string;
    verificationExpiresAt: Date;
  }): Promise<{ user: UserRecord; organization: OrganizationRecord; membership: MembershipWithOrg }>;
  recordFailedLogin(userId: string, failedLoginCount: number, lockedUntil: Date | null): Promise<void>;
  resetFailedLogin(userId: string): Promise<void>;
  updateUserFullName(userId: string, fullName: string): Promise<UserRecord>;
  createVerificationToken(input: {
    userId: string;
    type: TokenKind;
    tokenHash: string;
    expiresAt: Date;
    invalidateExisting?: boolean;
  }): Promise<VerificationTokenRecord>;
  consumeEmailVerificationToken(tokenHash: string, now: Date): Promise<UserRecord | null>;
  findValidToken(tokenHash: string, type: TokenKind, now: Date): Promise<VerificationTokenRecord | null>;
  resetPasswordWithToken(input: {
    tokenId: string;
    userId: string;
    newPasswordHash: string;
    now: Date;
  }): Promise<void>;
  listMembershipsForUser(userId: string): Promise<MembershipWithOrg[]>;
  findMembershipById(membershipId: string): Promise<MembershipWithOrg | null>;
  findMembershipByUserAndOrg(userId: string, organizationId: string): Promise<MembershipWithOrg | null>;
  findOrganizationById(organizationId: string): Promise<OrganizationRecord | null>;
  createOrganizationMembership(input: {
    organizationId: string;
    userId: string;
    role: Role;
  }): Promise<OrgMemberRecord>;
  listOrganizationMembers(organizationId: string): Promise<OrgMemberRecord[]>;
  updateMembershipRole(membershipId: string, organizationId: string, role: Role): Promise<OrgMemberRecord | null>;
  countOrganizationAdmins(organizationId: string): Promise<number>;
  createSession(input: {
    userId: string;
    organizationId: string;
    tokenHash: string;
    csrfTokenHash: string;
    expiresAt: Date;
    maxExpiresAt: Date;
    ipAddress: string | null;
    userAgent: string | null;
  }): Promise<SessionRecord>;
  findSessionWithUser(tokenHash: string): Promise<SessionWithUserAndMemberships | null>;
  renewSession(sessionId: string, expiresAt: Date, lastActivityAt: Date): Promise<void>;
  updateSessionOrganization(sessionId: string, userId: string, organizationId: string): Promise<SessionRecord | null>;
  listSessionsForUser(userId: string, now: Date): Promise<SessionRecord[]>;
  revokeSessionByTokenHash(tokenHash: string, now: Date): Promise<SessionRecord | null>;
  revokeSessionByIdForUser(sessionId: string, userId: string, now: Date): Promise<SessionRecord | null>;
  revokeAllUserSessions(userId: string, now: Date, exceptSessionId?: string): Promise<void>;
  createAuditLog(input: AuditLogInput): Promise<void>;
  listAuditLogsForOrganization(organizationId: string, limit?: number): Promise<AuditLogRecord[]>;
}

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id } });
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
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          fullName: input.fullName,
          passwordHash: input.passwordHash,
        },
      });
      const organization = await tx.organization.create({
        data: {
          name: input.organizationName,
          slug: input.organizationSlug,
        },
      });
      const membership = await tx.organizationMembership.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          role: "ADMIN",
        },
        include: { organization: true },
      });
      await tx.verificationToken.create({
        data: {
          userId: user.id,
          type: "EMAIL_VERIFICATION",
          tokenHash: input.verificationTokenHash,
          expiresAt: input.verificationExpiresAt,
        },
      });
      return {
        user,
        organization,
        membership: {
          ...membership,
          role: membership.role as Role,
        },
      };
    });
  }

  async recordFailedLogin(userId: string, failedLoginCount: number, lockedUntil: Date | null): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginCount, lockedUntil },
    });
  }

  async resetFailedLogin(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginCount: 0, lockedUntil: null },
    });
  }

  async updateUserFullName(userId: string, fullName: string): Promise<UserRecord> {
    return this.prisma.user.update({
      where: { id: userId },
      data: { fullName },
    });
  }

  async createVerificationToken(input: {
    userId: string;
    type: TokenKind;
    tokenHash: string;
    expiresAt: Date;
    invalidateExisting?: boolean;
  }): Promise<VerificationTokenRecord> {
    return this.prisma.$transaction(async (tx) => {
      if (input.invalidateExisting) {
        await tx.verificationToken.updateMany({
          where: { userId: input.userId, type: input.type, consumedAt: null },
          data: { consumedAt: new Date() },
        });
      }
      const created = await tx.verificationToken.create({
        data: {
          userId: input.userId,
          type: input.type,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
        },
      });
      return { ...created, type: created.type as TokenKind };
    });
  }

  async consumeEmailVerificationToken(tokenHash: string, now: Date): Promise<UserRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const token = await tx.verificationToken.findUnique({ where: { tokenHash } });
      if (!token || token.type !== "EMAIL_VERIFICATION" || token.consumedAt || token.expiresAt <= now) {
        return null;
      }
      await tx.verificationToken.update({
        where: { id: token.id },
        data: { consumedAt: now },
      });
      return tx.user.update({
        where: { id: token.userId },
        data: { emailVerifiedAt: now },
      });
    });
  }

  async findValidToken(tokenHash: string, type: TokenKind, now: Date): Promise<VerificationTokenRecord | null> {
    const token = await this.prisma.verificationToken.findUnique({ where: { tokenHash } });
    if (!token || token.type !== type || token.consumedAt || token.expiresAt <= now) {
      return null;
    }
    return { ...token, type: token.type as TokenKind };
  }

  async resetPasswordWithToken(input: {
    tokenId: string;
    userId: string;
    newPasswordHash: string;
    now: Date;
  }): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.update({
        where: { id: input.tokenId },
        data: { consumedAt: input.now },
      });
      await tx.user.update({
        where: { id: input.userId },
        data: {
          passwordHash: input.newPasswordHash,
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });
      await tx.session.updateMany({
        where: { userId: input.userId, revokedAt: null },
        data: { revokedAt: input.now },
      });
    });
  }

  async listMembershipsForUser(userId: string): Promise<MembershipWithOrg[]> {
    const rows = await this.prisma.organizationMembership.findMany({
      where: { userId },
      include: { organization: true },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((r) => ({ ...r, role: r.role as Role }));
  }

  async findMembershipById(membershipId: string): Promise<MembershipWithOrg | null> {
    const row = await this.prisma.organizationMembership.findUnique({
      where: { id: membershipId },
      include: { organization: true },
    });
    return row ? { ...row, role: row.role as Role } : null;
  }

  async findMembershipByUserAndOrg(userId: string, organizationId: string): Promise<MembershipWithOrg | null> {
    const row = await this.prisma.organizationMembership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      include: { organization: true },
    });
    return row ? { ...row, role: row.role as Role } : null;
  }

  async findOrganizationById(organizationId: string): Promise<OrganizationRecord | null> {
    return this.prisma.organization.findUnique({ where: { id: organizationId } });
  }

  async createOrganizationMembership(input: {
    organizationId: string;
    userId: string;
    role: Role;
  }): Promise<OrgMemberRecord> {
    const row = await this.prisma.organizationMembership.create({
      data: {
        organizationId: input.organizationId,
        userId: input.userId,
        role: input.role,
      },
      include: { user: true },
    });
    return {
      membershipId: row.id,
      userId: row.userId,
      organizationId: row.organizationId,
      email: row.user.email,
      fullName: row.user.fullName,
      emailVerifiedAt: row.user.emailVerifiedAt,
      role: row.role as Role,
      createdAt: row.createdAt,
    };
  }

  async listOrganizationMembers(organizationId: string): Promise<OrgMemberRecord[]> {
    const rows = await this.prisma.organizationMembership.findMany({
      where: { organizationId },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((row) => ({
      membershipId: row.id,
      userId: row.userId,
      organizationId: row.organizationId,
      email: row.user.email,
      fullName: row.user.fullName,
      emailVerifiedAt: row.user.emailVerifiedAt,
      role: row.role as Role,
      createdAt: row.createdAt,
    }));
  }

  async updateMembershipRole(membershipId: string, organizationId: string, role: Role): Promise<OrgMemberRecord | null> {
    const existing = await this.prisma.organizationMembership.findFirst({
      where: { id: membershipId, organizationId },
    });
    if (!existing) return null;
    const row = await this.prisma.organizationMembership.update({
      where: { id: membershipId },
      data: { role },
      include: { user: true },
    });
    return {
      membershipId: row.id,
      userId: row.userId,
      organizationId: row.organizationId,
      email: row.user.email,
      fullName: row.user.fullName,
      emailVerifiedAt: row.user.emailVerifiedAt,
      role: row.role as Role,
      createdAt: row.createdAt,
    };
  }

  async countOrganizationAdmins(organizationId: string): Promise<number> {
    return this.prisma.organizationMembership.count({
      where: { organizationId, role: "ADMIN" },
    });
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
    return this.prisma.session.create({ data: input });
  }

  async findSessionWithUser(tokenHash: string): Promise<SessionWithUserAndMemberships | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            memberships: {
              include: { organization: true },
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    });
    if (!session) return null;
    const { user } = session;
    return {
      session: {
        id: session.id,
        userId: session.userId,
        organizationId: session.organizationId,
        tokenHash: session.tokenHash,
        csrfTokenHash: session.csrfTokenHash,
        expiresAt: session.expiresAt,
        maxExpiresAt: session.maxExpiresAt,
        lastActivityAt: session.lastActivityAt,
        revokedAt: session.revokedAt,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
      },
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        passwordHash: user.passwordHash,
        emailVerifiedAt: user.emailVerifiedAt,
        failedLoginCount: user.failedLoginCount,
        lockedUntil: user.lockedUntil,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      memberships: user.memberships.map((m) => ({
        id: m.id,
        organizationId: m.organizationId,
        userId: m.userId,
        role: m.role as Role,
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
        organization: m.organization,
      })),
    };
  }

  async renewSession(sessionId: string, expiresAt: Date, lastActivityAt: Date): Promise<void> {
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { expiresAt, lastActivityAt },
    });
  }

  async updateSessionOrganization(sessionId: string, userId: string, organizationId: string): Promise<SessionRecord | null> {
    const existing = await this.prisma.session.findFirst({
      where: { id: sessionId, userId, revokedAt: null },
    });
    if (!existing) return null;
    return this.prisma.session.update({
      where: { id: sessionId },
      data: { organizationId },
    });
  }

  async listSessionsForUser(userId: string, now: Date): Promise<SessionRecord[]> {
    return this.prisma.session.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: now },
        maxExpiresAt: { gt: now },
      },
      orderBy: { lastActivityAt: "desc" },
    });
  }

  async revokeSessionByTokenHash(tokenHash: string, now: Date): Promise<SessionRecord | null> {
    const existing = await this.prisma.session.findUnique({ where: { tokenHash } });
    if (!existing || existing.revokedAt) return existing;
    return this.prisma.session.update({
      where: { id: existing.id },
      data: { revokedAt: now },
    });
  }

  async revokeSessionByIdForUser(sessionId: string, userId: string, now: Date): Promise<SessionRecord | null> {
    const existing = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
    });
    if (!existing) return null;
    if (existing.revokedAt) return existing;
    return this.prisma.session.update({
      where: { id: existing.id },
      data: { revokedAt: now },
    });
  }

  async revokeAllUserSessions(userId: string, now: Date, exceptSessionId?: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: now },
    });
  }

  async createAuditLog(input: AuditLogInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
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
        metadata: input.metadata ? (input.metadata as Prisma.InputJsonValue) : Prisma.DbNull,
      },
    });
  }

  async listAuditLogsForOrganization(organizationId: string, limit = 50): Promise<AuditLogRecord[]> {
    const rows = await this.prisma.auditLog.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return rows.map((row) => ({
      ...row,
      metadata: (row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : null),
    }));
  }
}
