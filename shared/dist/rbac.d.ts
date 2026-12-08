import { z } from "zod";
export declare const RoleSchema: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
export type Role = z.infer<typeof RoleSchema>;
export declare const PermissionSchema: z.ZodEnum<["machines:read", "machines:write", "machines:delete", "documents:read", "documents:write", "documents:delete", "diagnostics:read", "diagnostics:run", "investigations:read", "investigations:create", "investigations:update", "investigations:approve", "reports:read", "reports:create", "reports:export", "reports:approve", "settings:read", "settings:write", "settings:manage_members", "settings:view_audit"]>;
export type Permission = z.infer<typeof PermissionSchema>;
export declare const ALL_PERMISSIONS: readonly Permission[];
export declare const PERMISSION_DEFINITIONS: readonly {
    code: Permission;
    resource: string;
    action: string;
    description: string;
}[];
export declare const ROLE_PERMISSIONS: Record<Role, readonly Permission[]>;
export declare function getPermissionsForRole(role: Role): readonly Permission[];
export declare function hasPermission(role: Role, permission: Permission): boolean;
