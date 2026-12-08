import { z } from "zod";
import { apiSuccessSchema } from "./api.js";
import { PermissionSchema, RoleSchema } from "./rbac.js";

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(254, "Email address is too long");

export const PasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`)
  .refine((v) => /[A-Z]/.test(v), "Password must include at least one uppercase letter")
  .refine((v) => /[a-z]/.test(v), "Password must include at least one lowercase letter")
  .refine((v) => /\d/.test(v), "Password must include at least one digit")
  .refine((v) => /[^A-Za-z0-9]/.test(v), "Password must include at least one special character");

export const FullNameSchema = z
  .string()
  .trim()
  .min(2, "Full name must be at least 2 characters")
  .max(120, "Full name must be at most 120 characters");

export const OrganizationNameSchema = z
  .string()
  .trim()
  .min(2, "Organization name must be at least 2 characters")
  .max(120, "Organization name must be at most 120 characters");

export const TokenStringSchema = z
  .string()
  .trim()
  .min(16, "Invalid token")
  .max(256, "Invalid token");

/* ---------- Request Schemas ---------- */

export const RegisterRequestSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
  fullName: FullNameSchema,
  organizationName: OrganizationNameSchema,
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1, "Password is required").max(PASSWORD_MAX_LENGTH),
  organizationId: z.string().uuid().optional(),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const VerifyEmailRequestSchema = z.object({
  token: TokenStringSchema,
});
export type VerifyEmailRequest = z.infer<typeof VerifyEmailRequestSchema>;

export const ResendVerificationRequestSchema = z.object({
  email: EmailSchema,
});
export type ResendVerificationRequest = z.infer<typeof ResendVerificationRequestSchema>;

export const ForgotPasswordRequestSchema = z.object({
  email: EmailSchema,
});
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const ResetPasswordRequestSchema = z.object({
  token: TokenStringSchema,
  newPassword: PasswordSchema,
});
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

export const SwitchOrganizationRequestSchema = z.object({
  organizationId: z.string().uuid(),
});
export type SwitchOrganizationRequest = z.infer<typeof SwitchOrganizationRequestSchema>;

export const UpdateProfileRequestSchema = z.object({
  fullName: FullNameSchema,
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;

export const UpdateMemberRoleRequestSchema = z.object({
  role: RoleSchema,
});
export type UpdateMemberRoleRequest = z.infer<typeof UpdateMemberRoleRequestSchema>;

export const AddOrgMemberRequestSchema = z.object({
  email: EmailSchema,
  role: RoleSchema,
});
export type AddOrgMemberRequest = z.infer<typeof AddOrgMemberRequestSchema>;

/* ---------- Response Schemas ---------- */

export const UserProfileSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  emailVerified: z.boolean(),
  createdAt: z.string().datetime(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const OrganizationMembershipSummarySchema = z.object({
  organizationId: z.string().uuid(),
  organizationName: z.string(),
  organizationSlug: z.string(),
  role: RoleSchema,
  permissions: z.array(PermissionSchema),
  isActive: z.boolean(),
});
export type OrganizationMembershipSummary = z.infer<typeof OrganizationMembershipSummarySchema>;

export const SessionInfoSchema = z.object({
  id: z.string().uuid(),
  expiresAt: z.string().datetime(),
  lastActivityAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  isCurrent: z.boolean(),
});
export type SessionInfo = z.infer<typeof SessionInfoSchema>;

export const AuthStateDataSchema = z.object({
  user: UserProfileSchema,
  activeOrganization: OrganizationMembershipSummarySchema,
  memberships: z.array(OrganizationMembershipSummarySchema),
  session: SessionInfoSchema,
  csrfToken: z.string().min(1),
});
export type AuthStateData = z.infer<typeof AuthStateDataSchema>;

export const CsrfDataSchema = z.object({
  csrfToken: z.string().min(1),
});
export type CsrfData = z.infer<typeof CsrfDataSchema>;

export const MessageDataSchema = z.object({
  message: z.string(),
});
export type MessageData = z.infer<typeof MessageDataSchema>;

export const RegisterDataSchema = z.object({
  user: UserProfileSchema,
  organizationId: z.string().uuid(),
  organizationName: z.string(),
  requiresEmailVerification: z.boolean(),
  message: z.string(),
});
export type RegisterData = z.infer<typeof RegisterDataSchema>;

export const SessionListDataSchema = z.object({
  sessions: z.array(SessionInfoSchema),
});
export type SessionListData = z.infer<typeof SessionListDataSchema>;

export const OrgMemberSchema = z.object({
  membershipId: z.string().uuid(),
  userId: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  emailVerified: z.boolean(),
  role: RoleSchema,
  createdAt: z.string().datetime(),
});
export type OrgMember = z.infer<typeof OrgMemberSchema>;

export const OrgMemberListDataSchema = z.object({
  organizationId: z.string().uuid(),
  organizationName: z.string(),
  members: z.array(OrgMemberSchema),
});
export type OrgMemberListData = z.infer<typeof OrgMemberListDataSchema>;

export const AuditLogEntrySchema = z.object({
  id: z.string().uuid(),
  action: z.string(),
  outcome: z.string(),
  userId: z.string().uuid().nullable(),
  resourceType: z.string().nullable(),
  resourceId: z.string().nullable(),
  ipAddress: z.string().nullable(),
  requestId: z.string().nullable(),
  createdAt: z.string().datetime(),
  metadata: z.record(z.unknown()).nullable(),
});
export type AuditLogEntry = z.infer<typeof AuditLogEntrySchema>;

export const AuditLogListDataSchema = z.object({
  organizationId: z.string().uuid(),
  logs: z.array(AuditLogEntrySchema),
});
export type AuditLogListData = z.infer<typeof AuditLogListDataSchema>;

export const OrgSettingsDataSchema = z.object({
  organizationId: z.string().uuid(),
  organizationName: z.string(),
  organizationSlug: z.string(),
  activeRole: RoleSchema,
  permissions: z.array(PermissionSchema),
});
export type OrgSettingsData = z.infer<typeof OrgSettingsDataSchema>;

export const AuthResponseSchema = apiSuccessSchema(AuthStateDataSchema);
export const CsrfResponseSchema = apiSuccessSchema(CsrfDataSchema);
export const MessageResponseSchema = apiSuccessSchema(MessageDataSchema);
export const RegisterResponseSchema = apiSuccessSchema(RegisterDataSchema);
export const SessionListResponseSchema = apiSuccessSchema(SessionListDataSchema);
export const OrgMemberListResponseSchema = apiSuccessSchema(OrgMemberListDataSchema);
export const OrgMemberResponseSchema = apiSuccessSchema(OrgMemberSchema);
export const AuditLogListResponseSchema = apiSuccessSchema(AuditLogListDataSchema);
export const OrgSettingsResponseSchema = apiSuccessSchema(OrgSettingsDataSchema);
