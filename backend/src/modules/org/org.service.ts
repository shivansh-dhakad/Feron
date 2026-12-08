import {
  getPermissionsForRole,
  type AddOrgMemberRequest,
  type AuditLogListData,
  type OrgMember,
  type OrgMemberListData,
  type OrgSettingsData,
  type Role,
} from "@maintiq/contracts";
import { AppError } from "../../lib/errors.js";
import type { AuthRepository, OrgMemberRecord } from "../auth/auth.repository.js";
import type { RequestContext } from "../auth/auth.service.js";
import type { SessionCache } from "../auth/session-cache.js";

function toOrgMember(row: OrgMemberRecord): OrgMember {
  return {
    membershipId: row.membershipId,
    userId: row.userId,
    email: row.email,
    fullName: row.fullName,
    emailVerified: Boolean(row.emailVerifiedAt),
    role: row.role,
    createdAt: row.createdAt.toISOString(),
  };
}

export class OrgService {
  constructor(
    private readonly repo: AuthRepository,
    private readonly sessionCache: SessionCache,
  ) {}

  assertOrganizationScope(requestedOrgId: string, activeOrgId: string): void {
    if (requestedOrgId !== activeOrgId) {
      throw new AppError("FORBIDDEN", "Access denied for the requested organization");
    }
  }

  async getSettings(organizationId: string, activeRole: Role): Promise<OrgSettingsData> {
    const org = await this.repo.findOrganizationById(organizationId);
    if (!org) {
      throw new AppError("NOT_FOUND", "Organization not found");
    }
    return {
      organizationId: org.id,
      organizationName: org.name,
      organizationSlug: org.slug,
      activeRole,
      permissions: [...getPermissionsForRole(activeRole)],
    };
  }

  async listMembers(organizationId: string): Promise<OrgMemberListData> {
    const org = await this.repo.findOrganizationById(organizationId);
    if (!org) {
      throw new AppError("NOT_FOUND", "Organization not found");
    }
    const members = await this.repo.listOrganizationMembers(organizationId);
    return {
      organizationId: org.id,
      organizationName: org.name,
      members: members.map(toOrgMember),
    };
  }

  async addMember(
    organizationId: string,
    actorUserId: string,
    input: AddOrgMemberRequest,
    ctx: RequestContext,
  ): Promise<OrgMember> {
    const targetUser = await this.repo.findUserByEmail(input.email);
    if (!targetUser) {
      throw new AppError("NOT_FOUND", "No registered user found with that email address");
    }
    const existing = await this.repo.findMembershipByUserAndOrg(targetUser.id, organizationId);
    if (existing) {
      throw new AppError("CONFLICT", "User is already a member of this organization");
    }

    const created = await this.repo.createOrganizationMembership({
      organizationId,
      userId: targetUser.id,
      role: input.role,
    });
    await this.sessionCache.invalidateUser(targetUser.id);

    await this.repo.createAuditLog({
      organizationId,
      userId: actorUserId,
      action: "org.member_add",
      resourceType: "organization_membership",
      resourceId: created.membershipId,
      outcome: "success",
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: { targetUserId: targetUser.id, role: input.role },
    });

    return toOrgMember(created);
  }

  async updateMemberRole(
    organizationId: string,
    actorUserId: string,
    membershipId: string,
    newRole: Role,
    ctx: RequestContext,
  ): Promise<OrgMember> {
    const target = await this.repo.findMembershipById(membershipId);
    if (!target || target.organizationId !== organizationId) {
      await this.repo.createAuditLog({
        organizationId,
        userId: actorUserId,
        action: "org.member_role_update",
        resourceType: "organization_membership",
        resourceId: membershipId,
        outcome: "denied",
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: "cross_org_or_missing_membership" },
      });
      throw new AppError("NOT_FOUND", "Organization membership not found");
    }

    if (target.role === "ADMIN" && newRole !== "ADMIN") {
      const adminCount = await this.repo.countOrganizationAdmins(organizationId);
      if (adminCount <= 1) {
        throw new AppError("CONFLICT", "Cannot demote the last administrator of an organization");
      }
    }

    const updated = await this.repo.updateMembershipRole(membershipId, organizationId, newRole);
    if (!updated) {
      throw new AppError("NOT_FOUND", "Organization membership not found");
    }

    await this.sessionCache.invalidateUser(updated.userId);

    await this.repo.createAuditLog({
      organizationId,
      userId: actorUserId,
      action: "org.member_role_update",
      resourceType: "organization_membership",
      resourceId: membershipId,
      outcome: "success",
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: { targetUserId: updated.userId, previousRole: target.role, newRole },
    });

    return toOrgMember(updated);
  }

  async listAuditLogs(organizationId: string): Promise<AuditLogListData> {
    const logs = await this.repo.listAuditLogsForOrganization(organizationId, 100);
    return {
      organizationId,
      logs: logs.map((l) => ({
        id: l.id,
        action: l.action,
        outcome: l.outcome,
        userId: l.userId,
        resourceType: l.resourceType,
        resourceId: l.resourceId,
        ipAddress: l.ipAddress,
        requestId: l.requestId,
        createdAt: l.createdAt.toISOString(),
        metadata: l.metadata,
      })),
    };
  }
}
