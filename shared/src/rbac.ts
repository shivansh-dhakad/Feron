import { z } from "zod";

export const RoleSchema = z.enum([
  "ADMIN",
  "MAINTENANCE_ENGINEER",
  "ANALYST",
  "VIEWER",
]);
export type Role = z.infer<typeof RoleSchema>;

export const PermissionSchema = z.enum([
  "machines:read",
  "machines:write",
  "machines:delete",
  "documents:read",
  "documents:write",
  "documents:delete",
  "diagnostics:read",
  "diagnostics:run",
  "investigations:read",
  "investigations:create",
  "investigations:update",
  "investigations:approve",
  "reports:read",
  "reports:create",
  "reports:export",
  "reports:approve",
  "settings:read",
  "settings:write",
  "settings:manage_members",
  "settings:view_audit",
]);
export type Permission = z.infer<typeof PermissionSchema>;

export const ALL_PERMISSIONS: readonly Permission[] = PermissionSchema.options;

export const PERMISSION_DEFINITIONS: readonly {
  code: Permission;
  resource: string;
  action: string;
  description: string;
}[] = [
  { code: "machines:read", resource: "machines", action: "read", description: "View machines and asset metadata" },
  { code: "machines:write", resource: "machines", action: "write", description: "Create and update machine records" },
  { code: "machines:delete", resource: "machines", action: "delete", description: "Archive or remove machine records" },
  { code: "documents:read", resource: "documents", action: "read", description: "View technical manuals and SOP documents" },
  { code: "documents:write", resource: "documents", action: "write", description: "Upload and index technical documentation" },
  { code: "documents:delete", resource: "documents", action: "delete", description: "Remove uploaded technical documentation" },
  { code: "diagnostics:read", resource: "diagnostics", action: "read", description: "View diagnostic runs and sensor features" },
  { code: "diagnostics:run", resource: "diagnostics", action: "run", description: "Trigger ML fault diagnostic scoring" },
  { code: "investigations:read", resource: "investigations", action: "read", description: "View fault investigations and citations" },
  { code: "investigations:create", resource: "investigations", action: "create", description: "Start new fault investigations" },
  { code: "investigations:update", resource: "investigations", action: "update", description: "Update investigation notes and status" },
  { code: "investigations:approve", resource: "investigations", action: "approve", description: "Sign off on investigation conclusions" },
  { code: "reports:read", resource: "reports", action: "read", description: "View maintenance reports" },
  { code: "reports:create", resource: "reports", action: "create", description: "Draft maintenance reports" },
  { code: "reports:export", resource: "reports", action: "export", description: "Export maintenance reports" },
  { code: "reports:approve", resource: "reports", action: "approve", description: "Approve maintenance action reports" },
  { code: "settings:read", resource: "settings", action: "read", description: "View organization settings and members" },
  { code: "settings:write", resource: "settings", action: "write", description: "Modify organization settings" },
  { code: "settings:manage_members", resource: "settings", action: "manage_members", description: "Manage organization memberships and roles" },
  { code: "settings:view_audit", resource: "settings", action: "view_audit", description: "Inspect organization security audit logs" },
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: ALL_PERMISSIONS,
  MAINTENANCE_ENGINEER: [
    "machines:read",
    "machines:write",
    "documents:read",
    "documents:write",
    "diagnostics:read",
    "diagnostics:run",
    "investigations:read",
    "investigations:create",
    "investigations:update",
    "investigations:approve",
    "reports:read",
    "reports:create",
    "reports:export",
    "reports:approve",
    "settings:read",
  ],
  ANALYST: [
    "machines:read",
    "documents:read",
    "diagnostics:read",
    "diagnostics:run",
    "investigations:read",
    "investigations:create",
    "investigations:update",
    "reports:read",
    "reports:create",
    "reports:export",
    "settings:read",
  ],
  VIEWER: [
    "machines:read",
    "documents:read",
    "diagnostics:read",
    "investigations:read",
    "reports:read",
    "settings:read",
  ],
};

export function getPermissionsForRole(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
