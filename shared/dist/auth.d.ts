import { z } from "zod";
export declare const PASSWORD_MIN_LENGTH = 12;
export declare const PASSWORD_MAX_LENGTH = 128;
export declare const EmailSchema: z.ZodString;
export declare const PasswordSchema: z.ZodEffects<z.ZodEffects<z.ZodEffects<z.ZodEffects<z.ZodString, string, string>, string, string>, string, string>, string, string>;
export declare const FullNameSchema: z.ZodString;
export declare const OrganizationNameSchema: z.ZodString;
export declare const TokenStringSchema: z.ZodString;
export declare const RegisterRequestSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodEffects<z.ZodEffects<z.ZodEffects<z.ZodEffects<z.ZodString, string, string>, string, string>, string, string>, string, string>;
    fullName: z.ZodString;
    organizationName: z.ZodString;
}, "strip", z.ZodTypeAny, {
    email: string;
    password: string;
    fullName: string;
    organizationName: string;
}, {
    email: string;
    password: string;
    fullName: string;
    organizationName: string;
}>;
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;
export declare const LoginRequestSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
    organizationId: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    email: string;
    password: string;
    organizationId?: string | undefined;
}, {
    email: string;
    password: string;
    organizationId?: string | undefined;
}>;
export type LoginRequest = z.infer<typeof LoginRequestSchema>;
export declare const VerifyEmailRequestSchema: z.ZodObject<{
    token: z.ZodString;
}, "strip", z.ZodTypeAny, {
    token: string;
}, {
    token: string;
}>;
export type VerifyEmailRequest = z.infer<typeof VerifyEmailRequestSchema>;
export declare const ResendVerificationRequestSchema: z.ZodObject<{
    email: z.ZodString;
}, "strip", z.ZodTypeAny, {
    email: string;
}, {
    email: string;
}>;
export type ResendVerificationRequest = z.infer<typeof ResendVerificationRequestSchema>;
export declare const ForgotPasswordRequestSchema: z.ZodObject<{
    email: z.ZodString;
}, "strip", z.ZodTypeAny, {
    email: string;
}, {
    email: string;
}>;
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;
export declare const ResetPasswordRequestSchema: z.ZodObject<{
    token: z.ZodString;
    newPassword: z.ZodEffects<z.ZodEffects<z.ZodEffects<z.ZodEffects<z.ZodString, string, string>, string, string>, string, string>, string, string>;
}, "strip", z.ZodTypeAny, {
    token: string;
    newPassword: string;
}, {
    token: string;
    newPassword: string;
}>;
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;
export declare const SwitchOrganizationRequestSchema: z.ZodObject<{
    organizationId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    organizationId: string;
}, {
    organizationId: string;
}>;
export type SwitchOrganizationRequest = z.infer<typeof SwitchOrganizationRequestSchema>;
export declare const UpdateProfileRequestSchema: z.ZodObject<{
    fullName: z.ZodString;
}, "strip", z.ZodTypeAny, {
    fullName: string;
}, {
    fullName: string;
}>;
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;
export declare const UpdateMemberRoleRequestSchema: z.ZodObject<{
    role: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
}, "strip", z.ZodTypeAny, {
    role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
}, {
    role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
}>;
export type UpdateMemberRoleRequest = z.infer<typeof UpdateMemberRoleRequestSchema>;
export declare const AddOrgMemberRequestSchema: z.ZodObject<{
    email: z.ZodString;
    role: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
}, "strip", z.ZodTypeAny, {
    email: string;
    role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
}, {
    email: string;
    role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
}>;
export type AddOrgMemberRequest = z.infer<typeof AddOrgMemberRequestSchema>;
export declare const UserProfileSchema: z.ZodObject<{
    id: z.ZodString;
    email: z.ZodString;
    fullName: z.ZodString;
    emailVerified: z.ZodBoolean;
    createdAt: z.ZodString;
}, "strip", z.ZodTypeAny, {
    email: string;
    fullName: string;
    id: string;
    emailVerified: boolean;
    createdAt: string;
}, {
    email: string;
    fullName: string;
    id: string;
    emailVerified: boolean;
    createdAt: string;
}>;
export type UserProfile = z.infer<typeof UserProfileSchema>;
export declare const OrganizationMembershipSummarySchema: z.ZodObject<{
    organizationId: z.ZodString;
    organizationName: z.ZodString;
    organizationSlug: z.ZodString;
    role: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
    permissions: z.ZodArray<z.ZodEnum<["machines:read", "machines:write", "machines:delete", "documents:read", "documents:write", "documents:delete", "diagnostics:read", "diagnostics:run", "investigations:read", "investigations:create", "investigations:update", "investigations:approve", "reports:read", "reports:create", "reports:export", "reports:approve", "settings:read", "settings:write", "settings:manage_members", "settings:view_audit"]>, "many">;
    isActive: z.ZodBoolean;
}, "strip", z.ZodTypeAny, {
    organizationName: string;
    organizationId: string;
    role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
    organizationSlug: string;
    permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
    isActive: boolean;
}, {
    organizationName: string;
    organizationId: string;
    role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
    organizationSlug: string;
    permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
    isActive: boolean;
}>;
export type OrganizationMembershipSummary = z.infer<typeof OrganizationMembershipSummarySchema>;
export declare const SessionInfoSchema: z.ZodObject<{
    id: z.ZodString;
    expiresAt: z.ZodString;
    lastActivityAt: z.ZodString;
    createdAt: z.ZodString;
    ipAddress: z.ZodNullable<z.ZodString>;
    userAgent: z.ZodNullable<z.ZodString>;
    isCurrent: z.ZodBoolean;
}, "strip", z.ZodTypeAny, {
    id: string;
    createdAt: string;
    expiresAt: string;
    lastActivityAt: string;
    ipAddress: string | null;
    userAgent: string | null;
    isCurrent: boolean;
}, {
    id: string;
    createdAt: string;
    expiresAt: string;
    lastActivityAt: string;
    ipAddress: string | null;
    userAgent: string | null;
    isCurrent: boolean;
}>;
export type SessionInfo = z.infer<typeof SessionInfoSchema>;
export declare const AuthStateDataSchema: z.ZodObject<{
    user: z.ZodObject<{
        id: z.ZodString;
        email: z.ZodString;
        fullName: z.ZodString;
        emailVerified: z.ZodBoolean;
        createdAt: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        email: string;
        fullName: string;
        id: string;
        emailVerified: boolean;
        createdAt: string;
    }, {
        email: string;
        fullName: string;
        id: string;
        emailVerified: boolean;
        createdAt: string;
    }>;
    activeOrganization: z.ZodObject<{
        organizationId: z.ZodString;
        organizationName: z.ZodString;
        organizationSlug: z.ZodString;
        role: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
        permissions: z.ZodArray<z.ZodEnum<["machines:read", "machines:write", "machines:delete", "documents:read", "documents:write", "documents:delete", "diagnostics:read", "diagnostics:run", "investigations:read", "investigations:create", "investigations:update", "investigations:approve", "reports:read", "reports:create", "reports:export", "reports:approve", "settings:read", "settings:write", "settings:manage_members", "settings:view_audit"]>, "many">;
        isActive: z.ZodBoolean;
    }, "strip", z.ZodTypeAny, {
        organizationName: string;
        organizationId: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        isActive: boolean;
    }, {
        organizationName: string;
        organizationId: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        isActive: boolean;
    }>;
    memberships: z.ZodArray<z.ZodObject<{
        organizationId: z.ZodString;
        organizationName: z.ZodString;
        organizationSlug: z.ZodString;
        role: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
        permissions: z.ZodArray<z.ZodEnum<["machines:read", "machines:write", "machines:delete", "documents:read", "documents:write", "documents:delete", "diagnostics:read", "diagnostics:run", "investigations:read", "investigations:create", "investigations:update", "investigations:approve", "reports:read", "reports:create", "reports:export", "reports:approve", "settings:read", "settings:write", "settings:manage_members", "settings:view_audit"]>, "many">;
        isActive: z.ZodBoolean;
    }, "strip", z.ZodTypeAny, {
        organizationName: string;
        organizationId: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        isActive: boolean;
    }, {
        organizationName: string;
        organizationId: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        isActive: boolean;
    }>, "many">;
    session: z.ZodObject<{
        id: z.ZodString;
        expiresAt: z.ZodString;
        lastActivityAt: z.ZodString;
        createdAt: z.ZodString;
        ipAddress: z.ZodNullable<z.ZodString>;
        userAgent: z.ZodNullable<z.ZodString>;
        isCurrent: z.ZodBoolean;
    }, "strip", z.ZodTypeAny, {
        id: string;
        createdAt: string;
        expiresAt: string;
        lastActivityAt: string;
        ipAddress: string | null;
        userAgent: string | null;
        isCurrent: boolean;
    }, {
        id: string;
        createdAt: string;
        expiresAt: string;
        lastActivityAt: string;
        ipAddress: string | null;
        userAgent: string | null;
        isCurrent: boolean;
    }>;
    csrfToken: z.ZodString;
}, "strip", z.ZodTypeAny, {
    user: {
        email: string;
        fullName: string;
        id: string;
        emailVerified: boolean;
        createdAt: string;
    };
    activeOrganization: {
        organizationName: string;
        organizationId: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        isActive: boolean;
    };
    memberships: {
        organizationName: string;
        organizationId: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        isActive: boolean;
    }[];
    session: {
        id: string;
        createdAt: string;
        expiresAt: string;
        lastActivityAt: string;
        ipAddress: string | null;
        userAgent: string | null;
        isCurrent: boolean;
    };
    csrfToken: string;
}, {
    user: {
        email: string;
        fullName: string;
        id: string;
        emailVerified: boolean;
        createdAt: string;
    };
    activeOrganization: {
        organizationName: string;
        organizationId: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        isActive: boolean;
    };
    memberships: {
        organizationName: string;
        organizationId: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        isActive: boolean;
    }[];
    session: {
        id: string;
        createdAt: string;
        expiresAt: string;
        lastActivityAt: string;
        ipAddress: string | null;
        userAgent: string | null;
        isCurrent: boolean;
    };
    csrfToken: string;
}>;
export type AuthStateData = z.infer<typeof AuthStateDataSchema>;
export declare const CsrfDataSchema: z.ZodObject<{
    csrfToken: z.ZodString;
}, "strip", z.ZodTypeAny, {
    csrfToken: string;
}, {
    csrfToken: string;
}>;
export type CsrfData = z.infer<typeof CsrfDataSchema>;
export declare const MessageDataSchema: z.ZodObject<{
    message: z.ZodString;
}, "strip", z.ZodTypeAny, {
    message: string;
}, {
    message: string;
}>;
export type MessageData = z.infer<typeof MessageDataSchema>;
export declare const RegisterDataSchema: z.ZodObject<{
    user: z.ZodObject<{
        id: z.ZodString;
        email: z.ZodString;
        fullName: z.ZodString;
        emailVerified: z.ZodBoolean;
        createdAt: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        email: string;
        fullName: string;
        id: string;
        emailVerified: boolean;
        createdAt: string;
    }, {
        email: string;
        fullName: string;
        id: string;
        emailVerified: boolean;
        createdAt: string;
    }>;
    organizationId: z.ZodString;
    organizationName: z.ZodString;
    requiresEmailVerification: z.ZodBoolean;
    message: z.ZodString;
}, "strip", z.ZodTypeAny, {
    message: string;
    organizationName: string;
    organizationId: string;
    user: {
        email: string;
        fullName: string;
        id: string;
        emailVerified: boolean;
        createdAt: string;
    };
    requiresEmailVerification: boolean;
}, {
    message: string;
    organizationName: string;
    organizationId: string;
    user: {
        email: string;
        fullName: string;
        id: string;
        emailVerified: boolean;
        createdAt: string;
    };
    requiresEmailVerification: boolean;
}>;
export type RegisterData = z.infer<typeof RegisterDataSchema>;
export declare const SessionListDataSchema: z.ZodObject<{
    sessions: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        expiresAt: z.ZodString;
        lastActivityAt: z.ZodString;
        createdAt: z.ZodString;
        ipAddress: z.ZodNullable<z.ZodString>;
        userAgent: z.ZodNullable<z.ZodString>;
        isCurrent: z.ZodBoolean;
    }, "strip", z.ZodTypeAny, {
        id: string;
        createdAt: string;
        expiresAt: string;
        lastActivityAt: string;
        ipAddress: string | null;
        userAgent: string | null;
        isCurrent: boolean;
    }, {
        id: string;
        createdAt: string;
        expiresAt: string;
        lastActivityAt: string;
        ipAddress: string | null;
        userAgent: string | null;
        isCurrent: boolean;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    sessions: {
        id: string;
        createdAt: string;
        expiresAt: string;
        lastActivityAt: string;
        ipAddress: string | null;
        userAgent: string | null;
        isCurrent: boolean;
    }[];
}, {
    sessions: {
        id: string;
        createdAt: string;
        expiresAt: string;
        lastActivityAt: string;
        ipAddress: string | null;
        userAgent: string | null;
        isCurrent: boolean;
    }[];
}>;
export type SessionListData = z.infer<typeof SessionListDataSchema>;
export declare const OrgMemberSchema: z.ZodObject<{
    membershipId: z.ZodString;
    userId: z.ZodString;
    email: z.ZodString;
    fullName: z.ZodString;
    emailVerified: z.ZodBoolean;
    role: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
    createdAt: z.ZodString;
}, "strip", z.ZodTypeAny, {
    email: string;
    fullName: string;
    role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
    emailVerified: boolean;
    createdAt: string;
    membershipId: string;
    userId: string;
}, {
    email: string;
    fullName: string;
    role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
    emailVerified: boolean;
    createdAt: string;
    membershipId: string;
    userId: string;
}>;
export type OrgMember = z.infer<typeof OrgMemberSchema>;
export declare const OrgMemberListDataSchema: z.ZodObject<{
    organizationId: z.ZodString;
    organizationName: z.ZodString;
    members: z.ZodArray<z.ZodObject<{
        membershipId: z.ZodString;
        userId: z.ZodString;
        email: z.ZodString;
        fullName: z.ZodString;
        emailVerified: z.ZodBoolean;
        role: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
        createdAt: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        email: string;
        fullName: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        emailVerified: boolean;
        createdAt: string;
        membershipId: string;
        userId: string;
    }, {
        email: string;
        fullName: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        emailVerified: boolean;
        createdAt: string;
        membershipId: string;
        userId: string;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    organizationName: string;
    organizationId: string;
    members: {
        email: string;
        fullName: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        emailVerified: boolean;
        createdAt: string;
        membershipId: string;
        userId: string;
    }[];
}, {
    organizationName: string;
    organizationId: string;
    members: {
        email: string;
        fullName: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        emailVerified: boolean;
        createdAt: string;
        membershipId: string;
        userId: string;
    }[];
}>;
export type OrgMemberListData = z.infer<typeof OrgMemberListDataSchema>;
export declare const AuditLogEntrySchema: z.ZodObject<{
    id: z.ZodString;
    action: z.ZodString;
    outcome: z.ZodString;
    userId: z.ZodNullable<z.ZodString>;
    resourceType: z.ZodNullable<z.ZodString>;
    resourceId: z.ZodNullable<z.ZodString>;
    ipAddress: z.ZodNullable<z.ZodString>;
    requestId: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    metadata: z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}, "strip", z.ZodTypeAny, {
    requestId: string | null;
    id: string;
    createdAt: string;
    ipAddress: string | null;
    userId: string | null;
    action: string;
    outcome: string;
    resourceType: string | null;
    resourceId: string | null;
    metadata: Record<string, unknown> | null;
}, {
    requestId: string | null;
    id: string;
    createdAt: string;
    ipAddress: string | null;
    userId: string | null;
    action: string;
    outcome: string;
    resourceType: string | null;
    resourceId: string | null;
    metadata: Record<string, unknown> | null;
}>;
export type AuditLogEntry = z.infer<typeof AuditLogEntrySchema>;
export declare const AuditLogListDataSchema: z.ZodObject<{
    organizationId: z.ZodString;
    logs: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        action: z.ZodString;
        outcome: z.ZodString;
        userId: z.ZodNullable<z.ZodString>;
        resourceType: z.ZodNullable<z.ZodString>;
        resourceId: z.ZodNullable<z.ZodString>;
        ipAddress: z.ZodNullable<z.ZodString>;
        requestId: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        metadata: z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    }, "strip", z.ZodTypeAny, {
        requestId: string | null;
        id: string;
        createdAt: string;
        ipAddress: string | null;
        userId: string | null;
        action: string;
        outcome: string;
        resourceType: string | null;
        resourceId: string | null;
        metadata: Record<string, unknown> | null;
    }, {
        requestId: string | null;
        id: string;
        createdAt: string;
        ipAddress: string | null;
        userId: string | null;
        action: string;
        outcome: string;
        resourceType: string | null;
        resourceId: string | null;
        metadata: Record<string, unknown> | null;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    organizationId: string;
    logs: {
        requestId: string | null;
        id: string;
        createdAt: string;
        ipAddress: string | null;
        userId: string | null;
        action: string;
        outcome: string;
        resourceType: string | null;
        resourceId: string | null;
        metadata: Record<string, unknown> | null;
    }[];
}, {
    organizationId: string;
    logs: {
        requestId: string | null;
        id: string;
        createdAt: string;
        ipAddress: string | null;
        userId: string | null;
        action: string;
        outcome: string;
        resourceType: string | null;
        resourceId: string | null;
        metadata: Record<string, unknown> | null;
    }[];
}>;
export type AuditLogListData = z.infer<typeof AuditLogListDataSchema>;
export declare const OrgSettingsDataSchema: z.ZodObject<{
    organizationId: z.ZodString;
    organizationName: z.ZodString;
    organizationSlug: z.ZodString;
    activeRole: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
    permissions: z.ZodArray<z.ZodEnum<["machines:read", "machines:write", "machines:delete", "documents:read", "documents:write", "documents:delete", "diagnostics:read", "diagnostics:run", "investigations:read", "investigations:create", "investigations:update", "investigations:approve", "reports:read", "reports:create", "reports:export", "reports:approve", "settings:read", "settings:write", "settings:manage_members", "settings:view_audit"]>, "many">;
}, "strip", z.ZodTypeAny, {
    organizationName: string;
    organizationId: string;
    organizationSlug: string;
    permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
    activeRole: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
}, {
    organizationName: string;
    organizationId: string;
    organizationSlug: string;
    permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
    activeRole: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
}>;
export type OrgSettingsData = z.infer<typeof OrgSettingsDataSchema>;
export declare const AuthResponseSchema: z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        user: z.ZodObject<{
            id: z.ZodString;
            email: z.ZodString;
            fullName: z.ZodString;
            emailVerified: z.ZodBoolean;
            createdAt: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        }, {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        }>;
        activeOrganization: z.ZodObject<{
            organizationId: z.ZodString;
            organizationName: z.ZodString;
            organizationSlug: z.ZodString;
            role: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
            permissions: z.ZodArray<z.ZodEnum<["machines:read", "machines:write", "machines:delete", "documents:read", "documents:write", "documents:delete", "diagnostics:read", "diagnostics:run", "investigations:read", "investigations:create", "investigations:update", "investigations:approve", "reports:read", "reports:create", "reports:export", "reports:approve", "settings:read", "settings:write", "settings:manage_members", "settings:view_audit"]>, "many">;
            isActive: z.ZodBoolean;
        }, "strip", z.ZodTypeAny, {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        }, {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        }>;
        memberships: z.ZodArray<z.ZodObject<{
            organizationId: z.ZodString;
            organizationName: z.ZodString;
            organizationSlug: z.ZodString;
            role: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
            permissions: z.ZodArray<z.ZodEnum<["machines:read", "machines:write", "machines:delete", "documents:read", "documents:write", "documents:delete", "diagnostics:read", "diagnostics:run", "investigations:read", "investigations:create", "investigations:update", "investigations:approve", "reports:read", "reports:create", "reports:export", "reports:approve", "settings:read", "settings:write", "settings:manage_members", "settings:view_audit"]>, "many">;
            isActive: z.ZodBoolean;
        }, "strip", z.ZodTypeAny, {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        }, {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        }>, "many">;
        session: z.ZodObject<{
            id: z.ZodString;
            expiresAt: z.ZodString;
            lastActivityAt: z.ZodString;
            createdAt: z.ZodString;
            ipAddress: z.ZodNullable<z.ZodString>;
            userAgent: z.ZodNullable<z.ZodString>;
            isCurrent: z.ZodBoolean;
        }, "strip", z.ZodTypeAny, {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        }, {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        }>;
        csrfToken: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        user: {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        };
        activeOrganization: {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        };
        memberships: {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        }[];
        session: {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        };
        csrfToken: string;
    }, {
        user: {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        };
        activeOrganization: {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        };
        memberships: {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        }[];
        session: {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        };
        csrfToken: string;
    }>;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}, "strip", z.ZodTypeAny, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        user: {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        };
        activeOrganization: {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        };
        memberships: {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        }[];
        session: {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        };
        csrfToken: string;
    };
}, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        user: {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        };
        activeOrganization: {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        };
        memberships: {
            organizationName: string;
            organizationId: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            organizationSlug: string;
            permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
            isActive: boolean;
        }[];
        session: {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        };
        csrfToken: string;
    };
}>;
export declare const CsrfResponseSchema: z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        csrfToken: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        csrfToken: string;
    }, {
        csrfToken: string;
    }>;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}, "strip", z.ZodTypeAny, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        csrfToken: string;
    };
}, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        csrfToken: string;
    };
}>;
export declare const MessageResponseSchema: z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        message: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        message: string;
    }, {
        message: string;
    }>;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}, "strip", z.ZodTypeAny, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        message: string;
    };
}, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        message: string;
    };
}>;
export declare const RegisterResponseSchema: z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        user: z.ZodObject<{
            id: z.ZodString;
            email: z.ZodString;
            fullName: z.ZodString;
            emailVerified: z.ZodBoolean;
            createdAt: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        }, {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        }>;
        organizationId: z.ZodString;
        organizationName: z.ZodString;
        requiresEmailVerification: z.ZodBoolean;
        message: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        message: string;
        organizationName: string;
        organizationId: string;
        user: {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        };
        requiresEmailVerification: boolean;
    }, {
        message: string;
        organizationName: string;
        organizationId: string;
        user: {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        };
        requiresEmailVerification: boolean;
    }>;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}, "strip", z.ZodTypeAny, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        message: string;
        organizationName: string;
        organizationId: string;
        user: {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        };
        requiresEmailVerification: boolean;
    };
}, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        message: string;
        organizationName: string;
        organizationId: string;
        user: {
            email: string;
            fullName: string;
            id: string;
            emailVerified: boolean;
            createdAt: string;
        };
        requiresEmailVerification: boolean;
    };
}>;
export declare const SessionListResponseSchema: z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        sessions: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            expiresAt: z.ZodString;
            lastActivityAt: z.ZodString;
            createdAt: z.ZodString;
            ipAddress: z.ZodNullable<z.ZodString>;
            userAgent: z.ZodNullable<z.ZodString>;
            isCurrent: z.ZodBoolean;
        }, "strip", z.ZodTypeAny, {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        }, {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        sessions: {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        }[];
    }, {
        sessions: {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        }[];
    }>;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}, "strip", z.ZodTypeAny, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        sessions: {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        }[];
    };
}, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        sessions: {
            id: string;
            createdAt: string;
            expiresAt: string;
            lastActivityAt: string;
            ipAddress: string | null;
            userAgent: string | null;
            isCurrent: boolean;
        }[];
    };
}>;
export declare const OrgMemberListResponseSchema: z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        organizationId: z.ZodString;
        organizationName: z.ZodString;
        members: z.ZodArray<z.ZodObject<{
            membershipId: z.ZodString;
            userId: z.ZodString;
            email: z.ZodString;
            fullName: z.ZodString;
            emailVerified: z.ZodBoolean;
            role: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
            createdAt: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            email: string;
            fullName: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            emailVerified: boolean;
            createdAt: string;
            membershipId: string;
            userId: string;
        }, {
            email: string;
            fullName: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            emailVerified: boolean;
            createdAt: string;
            membershipId: string;
            userId: string;
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        organizationName: string;
        organizationId: string;
        members: {
            email: string;
            fullName: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            emailVerified: boolean;
            createdAt: string;
            membershipId: string;
            userId: string;
        }[];
    }, {
        organizationName: string;
        organizationId: string;
        members: {
            email: string;
            fullName: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            emailVerified: boolean;
            createdAt: string;
            membershipId: string;
            userId: string;
        }[];
    }>;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}, "strip", z.ZodTypeAny, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        organizationName: string;
        organizationId: string;
        members: {
            email: string;
            fullName: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            emailVerified: boolean;
            createdAt: string;
            membershipId: string;
            userId: string;
        }[];
    };
}, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        organizationName: string;
        organizationId: string;
        members: {
            email: string;
            fullName: string;
            role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
            emailVerified: boolean;
            createdAt: string;
            membershipId: string;
            userId: string;
        }[];
    };
}>;
export declare const OrgMemberResponseSchema: z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        membershipId: z.ZodString;
        userId: z.ZodString;
        email: z.ZodString;
        fullName: z.ZodString;
        emailVerified: z.ZodBoolean;
        role: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
        createdAt: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        email: string;
        fullName: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        emailVerified: boolean;
        createdAt: string;
        membershipId: string;
        userId: string;
    }, {
        email: string;
        fullName: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        emailVerified: boolean;
        createdAt: string;
        membershipId: string;
        userId: string;
    }>;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}, "strip", z.ZodTypeAny, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        email: string;
        fullName: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        emailVerified: boolean;
        createdAt: string;
        membershipId: string;
        userId: string;
    };
}, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        email: string;
        fullName: string;
        role: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
        emailVerified: boolean;
        createdAt: string;
        membershipId: string;
        userId: string;
    };
}>;
export declare const AuditLogListResponseSchema: z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        organizationId: z.ZodString;
        logs: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            action: z.ZodString;
            outcome: z.ZodString;
            userId: z.ZodNullable<z.ZodString>;
            resourceType: z.ZodNullable<z.ZodString>;
            resourceId: z.ZodNullable<z.ZodString>;
            ipAddress: z.ZodNullable<z.ZodString>;
            requestId: z.ZodNullable<z.ZodString>;
            createdAt: z.ZodString;
            metadata: z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        }, "strip", z.ZodTypeAny, {
            requestId: string | null;
            id: string;
            createdAt: string;
            ipAddress: string | null;
            userId: string | null;
            action: string;
            outcome: string;
            resourceType: string | null;
            resourceId: string | null;
            metadata: Record<string, unknown> | null;
        }, {
            requestId: string | null;
            id: string;
            createdAt: string;
            ipAddress: string | null;
            userId: string | null;
            action: string;
            outcome: string;
            resourceType: string | null;
            resourceId: string | null;
            metadata: Record<string, unknown> | null;
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        organizationId: string;
        logs: {
            requestId: string | null;
            id: string;
            createdAt: string;
            ipAddress: string | null;
            userId: string | null;
            action: string;
            outcome: string;
            resourceType: string | null;
            resourceId: string | null;
            metadata: Record<string, unknown> | null;
        }[];
    }, {
        organizationId: string;
        logs: {
            requestId: string | null;
            id: string;
            createdAt: string;
            ipAddress: string | null;
            userId: string | null;
            action: string;
            outcome: string;
            resourceType: string | null;
            resourceId: string | null;
            metadata: Record<string, unknown> | null;
        }[];
    }>;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}, "strip", z.ZodTypeAny, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        organizationId: string;
        logs: {
            requestId: string | null;
            id: string;
            createdAt: string;
            ipAddress: string | null;
            userId: string | null;
            action: string;
            outcome: string;
            resourceType: string | null;
            resourceId: string | null;
            metadata: Record<string, unknown> | null;
        }[];
    };
}, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        organizationId: string;
        logs: {
            requestId: string | null;
            id: string;
            createdAt: string;
            ipAddress: string | null;
            userId: string | null;
            action: string;
            outcome: string;
            resourceType: string | null;
            resourceId: string | null;
            metadata: Record<string, unknown> | null;
        }[];
    };
}>;
export declare const OrgSettingsResponseSchema: z.ZodObject<{
    success: z.ZodLiteral<true>;
    data: z.ZodObject<{
        organizationId: z.ZodString;
        organizationName: z.ZodString;
        organizationSlug: z.ZodString;
        activeRole: z.ZodEnum<["ADMIN", "MAINTENANCE_ENGINEER", "ANALYST", "VIEWER"]>;
        permissions: z.ZodArray<z.ZodEnum<["machines:read", "machines:write", "machines:delete", "documents:read", "documents:write", "documents:delete", "diagnostics:read", "diagnostics:run", "investigations:read", "investigations:create", "investigations:update", "investigations:approve", "reports:read", "reports:create", "reports:export", "reports:approve", "settings:read", "settings:write", "settings:manage_members", "settings:view_audit"]>, "many">;
    }, "strip", z.ZodTypeAny, {
        organizationName: string;
        organizationId: string;
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        activeRole: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
    }, {
        organizationName: string;
        organizationId: string;
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        activeRole: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
    }>;
    meta: z.ZodObject<{
        requestId: z.ZodString;
        timestamp: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        requestId: string;
        timestamp: string;
    }, {
        requestId: string;
        timestamp: string;
    }>;
}, "strip", z.ZodTypeAny, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        organizationName: string;
        organizationId: string;
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        activeRole: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
    };
}, {
    success: true;
    meta: {
        requestId: string;
        timestamp: string;
    };
    data: {
        organizationName: string;
        organizationId: string;
        organizationSlug: string;
        permissions: ("machines:read" | "machines:write" | "machines:delete" | "documents:read" | "documents:write" | "documents:delete" | "diagnostics:read" | "diagnostics:run" | "investigations:read" | "investigations:create" | "investigations:update" | "investigations:approve" | "reports:read" | "reports:create" | "reports:export" | "reports:approve" | "settings:read" | "settings:write" | "settings:manage_members" | "settings:view_audit")[];
        activeRole: "ADMIN" | "MAINTENANCE_ENGINEER" | "ANALYST" | "VIEWER";
    };
}>;
