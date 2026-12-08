import { Router, type RequestHandler } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { requirePermission } from "../../middleware/require-permission.js";
import type { AuthRepository } from "../auth/auth.repository.js";
import type { OrgController } from "./org.controller.js";

export function orgRoutes(
  controller: OrgController,
  repo: AuthRepository,
  requireAuth: RequestHandler,
  csrfGuard: RequestHandler,
): Router {
  const router = Router();

  router.use(requireAuth);

  router.get("/settings", requirePermission("settings:read", repo), asyncHandler(controller.getSettings));
  router.get(
    "/workspaces/:organizationId/settings",
    requirePermission("settings:read", repo),
    asyncHandler(controller.getScopedOrganizationSettings),
  );
  router.get("/members", requirePermission("settings:read", repo), asyncHandler(controller.listMembers));
  router.post(
    "/members",
    csrfGuard,
    requirePermission("settings:manage_members", repo),
    asyncHandler(controller.addMember),
  );
  router.patch(
    "/members/:membershipId/role",
    csrfGuard,
    requirePermission("settings:manage_members", repo),
    asyncHandler(controller.updateMemberRole),
  );
  router.get("/audit-logs", requirePermission("settings:view_audit", repo), asyncHandler(controller.listAuditLogs));

  return router;
}
