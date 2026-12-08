import { AddOrgMemberRequestSchema, UpdateMemberRoleRequestSchema } from "@maintiq/contracts";
import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../lib/errors.js";
import { sendSuccess } from "../../lib/respond.js";
import { extractRequestContext, getAuthContext } from "../../middleware/authenticate.js";
import type { OrgService } from "./org.service.js";

const UuidSchema = z.string().uuid("Invalid identifier");

export class OrgController {
  constructor(private readonly service: OrgService) {}

  getSettings = async (_req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    const data = await this.service.getSettings(
      ctx.auth.activeOrganization.organizationId,
      ctx.auth.activeOrganization.role,
    );
    sendSuccess(res, data);
  };

  getScopedOrganizationSettings = async (req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    const parsedOrgId = UuidSchema.safeParse(req.params["organizationId"]);
    if (!parsedOrgId.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid organization identifier");
    }
    this.service.assertOrganizationScope(parsedOrgId.data, ctx.auth.activeOrganization.organizationId);
    const data = await this.service.getSettings(
      parsedOrgId.data,
      ctx.auth.activeOrganization.role,
    );
    sendSuccess(res, data);
  };

  listMembers = async (_req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    const data = await this.service.listMembers(ctx.auth.activeOrganization.organizationId);
    sendSuccess(res, data);
  };

  addMember = async (req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    const parsed = AddOrgMemberRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Validation failed", parsed.error.issues);
    }
    const member = await this.service.addMember(
      ctx.auth.activeOrganization.organizationId,
      ctx.auth.user.id,
      parsed.data,
      extractRequestContext(req, res),
    );
    sendSuccess(res, member, 201);
  };

  updateMemberRole = async (req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    const parsedId = UuidSchema.safeParse(req.params["membershipId"]);
    if (!parsedId.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid membership identifier");
    }
    const parsedBody = UpdateMemberRoleRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      throw new AppError("VALIDATION_ERROR", parsedBody.error.issues[0]?.message ?? "Validation failed", parsedBody.error.issues);
    }
    const member = await this.service.updateMemberRole(
      ctx.auth.activeOrganization.organizationId,
      ctx.auth.user.id,
      parsedId.data,
      parsedBody.data.role,
      extractRequestContext(req, res),
    );
    sendSuccess(res, member);
  };

  listAuditLogs = async (_req: Request, res: Response): Promise<void> => {
    const ctx = getAuthContext(res);
    const data = await this.service.listAuditLogs(ctx.auth.activeOrganization.organizationId);
    sendSuccess(res, data);
  };
}
