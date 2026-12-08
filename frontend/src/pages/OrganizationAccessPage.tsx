import {
  AddOrgMemberRequestSchema,
  AuditLogListResponseSchema,
  OrgMemberListResponseSchema,
  OrgMemberResponseSchema,
  RoleSchema,
  type Role,
} from "@maintiq/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Shield, UserPlus, Users } from "lucide-react";
import { authKeys, useAuth } from "../auth/AuthProvider";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingIndicator,
  PageHeader,
  ResponsiveContainer,
  Select,
} from "../components/ui";
import { ApiClientError, apiGet, apiMutate } from "../lib/api";

const ROLES: readonly Role[] = RoleSchema.options;

export function OrganizationAccessPage() {
  const { activeOrganization, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canManageMembers = hasPermission("settings:manage_members");
  const canViewAudit = hasPermission("settings:view_audit");

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("MAINTENANCE_ENGINEER");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const membersQuery = useQuery({
    queryKey: [...authKeys.members, activeOrganization?.organizationId],
    queryFn: async ({ signal }) => {
      const res = await apiGet("/org/members", { schema: OrgMemberListResponseSchema, signal });
      return res.data;
    },
    enabled: Boolean(activeOrganization),
  });

  const auditQuery = useQuery({
    queryKey: [...authKeys.auditLogs, activeOrganization?.organizationId],
    queryFn: async ({ signal }) => {
      const res = await apiGet("/org/audit-logs", { schema: AuditLogListResponseSchema, signal });
      return res.data.logs;
    },
    enabled: Boolean(activeOrganization) && canViewAudit,
  });

  async function handleAddMember(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const parsed = AddOrgMemberRequestSchema.safeParse({ email, role });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email and role");
      return;
    }
    setAdding(true);
    try {
      await apiMutate("POST", "/org/members", {
        schema: OrgMemberResponseSchema,
        body: parsed.data,
      });
      setEmail("");
      setFeedback("Member added to organization.");
      await queryClient.invalidateQueries({ queryKey: authKeys.members });
      await queryClient.invalidateQueries({ queryKey: authKeys.auditLogs });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to add member.");
    } finally {
      setAdding(false);
    }
  }

  async function handleRoleChange(membershipId: string, nextRole: Role) {
    setError(null);
    setFeedback(null);
    try {
      await apiMutate("PATCH", `/org/members/${membershipId}/role`, {
        schema: OrgMemberResponseSchema,
        body: { role: nextRole },
      });
      setFeedback("Member role updated.");
      await queryClient.invalidateQueries({ queryKey: authKeys.members });
      await queryClient.invalidateQueries({ queryKey: authKeys.auditLogs });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to update role.");
    }
  }

  return (
    <ResponsiveContainer>
      <PageHeader
        eyebrow="Organization & RBAC"
        title={activeOrganization ? activeOrganization.organizationName : "Organization Access"}
        description="Role-based membership management and organization-isolated security audit trail."
        actions={activeOrganization ? <Badge tone="info">Role: {activeOrganization.role}</Badge> : null}
      />

      <div className="stack">
        {feedback ? (
          <div className="comparison-item" role="status" style={{ borderColor: "var(--color-success)" }}>
            <CheckCircle2 size={18} color="var(--color-success)" aria-hidden="true" />
            <p className="comparison-item__desc">{feedback}</p>
          </div>
        ) : null}

        {error ? (
          <div className="comparison-item" role="alert" style={{ borderColor: "var(--color-danger)" }}>
            <AlertCircle size={18} color="var(--color-danger)" aria-hidden="true" />
            <p className="comparison-item__desc" style={{ color: "var(--color-danger)" }}>{error}</p>
          </div>
        ) : null}

        {canManageMembers ? (
          <Card title="Add Verified User to Organization" headerAction={<UserPlus size={18} aria-hidden="true" />}>
            <form className="row" style={{ alignItems: "flex-end" }} onSubmit={(e) => void handleAddMember(e)}>
              <div style={{ flex: "1 1 16rem" }}>
                <Input
                  label="User email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="colleague@plant-org.com"
                  required
                />
              </div>
              <div style={{ flex: "0 1 14rem" }}>
                <Select
                  label="Role"
                  value={role}
                  options={ROLES.map((r) => ({ value: r, label: r }))}
                  onChange={(e) => setRole(e.target.value as Role)}
                />
              </div>
              <Button type="submit" variant="primary" loading={adding}>
                Add member
              </Button>
            </form>
          </Card>
        ) : null}

        <Card title="Organization Members" headerAction={<Users size={18} aria-hidden="true" />}>
          {membersQuery.isPending ? (
            <LoadingIndicator label="Loading organization members" />
          ) : membersQuery.isError ? (
            <ErrorState title="Organization members unavailable" description="Member information could not be loaded." action={<Button variant="secondary" onClick={() => void membersQuery.refetch()}>Retry</Button>} />
          ) : membersQuery.data?.members.length ? (
            <>
            <div className="workspace-table-desktop">
              <table className="schema-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th scope="col">Verified</th>
                  </tr>
                </thead>
                <tbody>
                  {membersQuery.data.members.map((m) => (
                    <tr key={m.membershipId}>
                      <td>{m.fullName}</td>
                      <td><code>{m.email}</code></td>
                      <td>
                        {canManageMembers ? (
                          <select
                            aria-label={`Role for ${m.email}`}
                            className="control"
                            style={{ minHeight: "2rem", width: "auto" }}
                            value={m.role}
                            onChange={(e) => void handleRoleChange(m.membershipId, e.target.value as Role)}
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                        ) : (
                          <Badge tone="neutral">{m.role}</Badge>
                        )}
                      </td>
                      <td>
                        <Badge tone={m.emailVerified ? "success" : "warning"}>
                          {m.emailVerified ? "Yes" : "Pending"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="workspace-mobile-list">
              {membersQuery.data.members.map((member) => <article className="workspace-mobile-card" key={member.membershipId}>
                <div className="workspace-card-heading"><strong>{member.fullName}</strong><Badge tone={member.emailVerified ? "success" : "warning"}>{member.emailVerified ? "Verified" : "Pending"}</Badge></div>
                <span className="workspace-muted">{member.email}</span>
                {canManageMembers ? <label className="field"><span className="field__label">Role</span><select aria-label={`Role for ${member.email}`} className="control" value={member.role} onChange={(event) => void handleRoleChange(member.membershipId, event.target.value as Role)}>{ROLES.map((item) => <option key={item} value={item}>{item}</option>)}</select></label> : <Badge tone="neutral">{member.role}</Badge>}
              </article>)}
            </div>
            </>
          ) : <EmptyState title="No organization members" description="There are no member records to display." />}
        </Card>

        {canViewAudit ? (
          <Card title="Organization Audit Log" headerAction={<Shield size={18} aria-hidden="true" />}>
            {auditQuery.isPending ? (
              <LoadingIndicator label="Loading audit logs" />
            ) : auditQuery.isError ? (
              <ErrorState title="Audit log unavailable" description="The organization security audit trail could not be loaded." action={<Button variant="secondary" onClick={() => void auditQuery.refetch()}>Retry</Button>} />
            ) : auditQuery.data?.length ? (
              <>
              <div className="workspace-table-desktop">
                <table className="schema-table">
                  <thead>
                    <tr>
                      <th scope="col">Timestamp</th>
                      <th scope="col">Action</th>
                      <th scope="col">Outcome</th>
                      <th scope="col">IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditQuery.data.map((log) => (
                      <tr key={log.id}>
                        <td>{new Date(log.createdAt).toLocaleString()}</td>
                        <td><code>{log.action}</code></td>
                        <td>
                          <Badge tone={log.outcome === "success" ? "success" : log.outcome === "denied" ? "warning" : "danger"}>
                            {log.outcome}
                          </Badge>
                        </td>
                        <td><code>{log.ipAddress ?? "-"}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="workspace-mobile-list">
                {auditQuery.data.map((log) => <article className="workspace-mobile-card" key={log.id}>
                  <div className="workspace-card-heading"><strong>{log.action}</strong><Badge tone={log.outcome === "success" ? "success" : log.outcome === "denied" ? "warning" : "danger"}>{log.outcome}</Badge></div>
                  <dl className="workspace-details workspace-details--compact"><div><dt>Timestamp</dt><dd>{new Date(log.createdAt).toLocaleString()}</dd></div><div><dt>IP</dt><dd>{log.ipAddress ?? "—"}</dd></div></dl>
                </article>)}
              </div>
              </>
            ) : <EmptyState title="No audit events" description="Organization audit events will appear here when recorded." />}
          </Card>
        ) : null}
      </div>
    </ResponsiveContainer>
  );
}
