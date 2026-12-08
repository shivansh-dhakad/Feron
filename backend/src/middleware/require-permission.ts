import { hasPermission, type Permission } from "@maintiq/contracts";
import type { RequestHandler } from "express";
import { AppError } from "../lib/errors.js";
import type { AuthRepository } from "../modules/auth/auth.repository.js";
import { extractRequestContext, getAuthContext } from "./authenticate.js";
import { asyncHandler } from "./async-handler.js";

export function requirePermission(permission: Permission, repo: AuthRepository): RequestHandler {
  return asyncHandler(async (req, res, next) => {
    const authCtx = getAuthContext(res);
    const role = authCtx.auth.activeOrganization.role;

    if (!hasPermission(role, permission)) {
      const reqCtx = extractRequestContext(req, res);
      await repo.createAuditLog({
        organizationId: authCtx.auth.activeOrganization.organizationId,
        userId: authCtx.auth.user.id,
        sessionId: authCtx.auth.session.id,
        action: "rbac.permission_denied",
        resourceType: permission.split(":")[0] ?? null,
        outcome: "denied",
        ipAddress: reqCtx.ipAddress,
        userAgent: reqCtx.userAgent,
        requestId: reqCtx.requestId,
        metadata: { requiredPermission: permission, role },
      });
      throw new AppError("FORBIDDEN", `Missing required permission: ${permission}`);
    }

    next();
  });
}
