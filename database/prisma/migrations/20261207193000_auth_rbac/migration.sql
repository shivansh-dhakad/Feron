-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'MAINTENANCE_ENGINEER', 'ANALYST', 'VIEWER');

-- CreateEnum
CREATE TYPE "TokenType" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET');

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "email_verified_at" TIMESTAMP(3),
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role" "Role" NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role","permission_id")
);

-- CreateTable
CREATE TABLE "organization_memberships" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "Role" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "csrf_token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "max_expires_at" TIMESTAMP(3) NOT NULL,
    "last_activity_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "TokenType" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "organization_id" UUID,
    "user_id" UUID,
    "session_id" UUID,
    "action" TEXT NOT NULL,
    "resource_type" TEXT,
    "resource_id" TEXT,
    "outcome" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "request_id" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE INDEX "organization_memberships_user_id_idx" ON "organization_memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "organization_memberships_organization_id_user_id_key" ON "organization_memberships"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_organization_id_idx" ON "sessions"("organization_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_token_hash_key" ON "verification_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "verification_tokens_user_id_type_idx" ON "verification_tokens"("user_id", "type");

-- CreateIndex
CREATE INDEX "audit_logs_organization_id_created_at_idx" ON "audit_logs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "audit_logs"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_memberships" ADD CONSTRAINT "organization_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_tokens" ADD CONSTRAINT "verification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed canonical permissions and role_permissions mapping
INSERT INTO "permissions" ("id", "code", "resource", "action", "description") VALUES
  ('10000000-0000-4000-8000-000000000001', 'machines:read', 'machines', 'read', 'View machines and asset metadata'),
  ('10000000-0000-4000-8000-000000000002', 'machines:write', 'machines', 'write', 'Create and update machine records'),
  ('10000000-0000-4000-8000-000000000003', 'machines:delete', 'machines', 'delete', 'Archive or remove machine records'),
  ('10000000-0000-4000-8000-000000000004', 'documents:read', 'documents', 'read', 'View technical manuals and SOP documents'),
  ('10000000-0000-4000-8000-000000000005', 'documents:write', 'documents', 'write', 'Upload and index technical documentation'),
  ('10000000-0000-4000-8000-000000000006', 'documents:delete', 'documents', 'delete', 'Remove uploaded technical documentation'),
  ('10000000-0000-4000-8000-000000000007', 'diagnostics:read', 'diagnostics', 'read', 'View diagnostic runs and sensor features'),
  ('10000000-0000-4000-8000-000000000008', 'diagnostics:run', 'diagnostics', 'run', 'Trigger ML fault diagnostic scoring'),
  ('10000000-0000-4000-8000-000000000009', 'investigations:read', 'investigations', 'read', 'View fault investigations and citations'),
  ('10000000-0000-4000-8000-000000000010', 'investigations:create', 'investigations', 'create', 'Start new fault investigations'),
  ('10000000-0000-4000-8000-000000000011', 'investigations:update', 'investigations', 'update', 'Update investigation notes and status'),
  ('10000000-0000-4000-8000-000000000012', 'investigations:approve', 'investigations', 'approve', 'Sign off on investigation conclusions'),
  ('10000000-0000-4000-8000-000000000013', 'reports:read', 'reports', 'read', 'View maintenance reports'),
  ('10000000-0000-4000-8000-000000000014', 'reports:create', 'reports', 'create', 'Draft maintenance reports'),
  ('10000000-0000-4000-8000-000000000015', 'reports:export', 'reports', 'export', 'Export maintenance reports'),
  ('10000000-0000-4000-8000-000000000016', 'reports:approve', 'reports', 'approve', 'Approve maintenance action reports'),
  ('10000000-0000-4000-8000-000000000017', 'settings:read', 'settings', 'read', 'View organization settings and members'),
  ('10000000-0000-4000-8000-000000000018', 'settings:write', 'settings', 'write', 'Modify organization settings'),
  ('10000000-0000-4000-8000-000000000019', 'settings:manage_members', 'settings', 'manage_members', 'Manage organization memberships and roles'),
  ('10000000-0000-4000-8000-000000000020', 'settings:view_audit', 'settings', 'view_audit', 'Inspect organization security audit logs');

-- ADMIN gets all permissions
INSERT INTO "role_permissions" ("role", "permission_id")
SELECT 'ADMIN'::"Role", "id" FROM "permissions";

-- MAINTENANCE_ENGINEER permissions
INSERT INTO "role_permissions" ("role", "permission_id")
SELECT 'MAINTENANCE_ENGINEER'::"Role", "id" FROM "permissions"
WHERE "code" IN (
  'machines:read', 'machines:write',
  'documents:read', 'documents:write',
  'diagnostics:read', 'diagnostics:run',
  'investigations:read', 'investigations:create', 'investigations:update', 'investigations:approve',
  'reports:read', 'reports:create', 'reports:export', 'reports:approve',
  'settings:read'
);

-- ANALYST permissions
INSERT INTO "role_permissions" ("role", "permission_id")
SELECT 'ANALYST'::"Role", "id" FROM "permissions"
WHERE "code" IN (
  'machines:read',
  'documents:read',
  'diagnostics:read', 'diagnostics:run',
  'investigations:read', 'investigations:create', 'investigations:update',
  'reports:read', 'reports:create', 'reports:export',
  'settings:read'
);

-- VIEWER permissions
INSERT INTO "role_permissions" ("role", "permission_id")
SELECT 'VIEWER'::"Role", "id" FROM "permissions"
WHERE "code" IN (
  'machines:read',
  'documents:read',
  'diagnostics:read',
  'investigations:read',
  'reports:read',
  'settings:read'
);
