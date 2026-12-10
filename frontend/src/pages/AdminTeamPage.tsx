import { OrgMemberResponseSchema, RoleSchema, type Role } from "@feron/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, KeyRound, Search, ShieldCheck, UserPlus, Users } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, Input, LoadingIndicator, PageHeader, ResponsiveContainer, Select } from "../components/ui";
import { ApiClientError, apiMutate } from "../lib/api";
import { formatDate, formatDateTime, teamRows, useAdminWorkspace } from "../lib/admin";

const ROLES: readonly Role[] = RoleSchema.options;

const ROLE_NOTES: Record<Role, string> = {
  ADMIN: "Full organization control, including members, audit logs and system administration.",
  MAINTENANCE_ENGINEER: "Runs diagnostics, records repairs and approves investigations.",
  ANALYST: "Analyses telemetry and reports without approving maintenance outcomes.",
  VIEWER: "Read-only access to machines, diagnostics, documents and reports.",
};

export function AdminTeamPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const workspace = useAdminWorkspace();
  const canManage = hasPermission("settings:manage_members");

  const [search, setSearch] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("MAINTENANCE_ENGINEER");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const machines = workspace.machines.data?.items ?? [];
  const cases = workspace.cases.data ?? [];
  const logs = workspace.audit.data ?? [];
  const rows = useMemo(
    () => teamRows(workspace.members.data ?? [], machines, cases, logs),
    [workspace.members.data, machines, cases, logs],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => !needle || `${row.fullName} ${row.email} ${row.role}`.toLowerCase().includes(needle));
  }, [rows, search]);

  const summary = useMemo(
    () => ({
      total: rows.length,
      admins: rows.filter((row) => row.role === "ADMIN").length,
      verified: rows.filter((row) => row.verified).length,
      notSeen: rows.filter((row) => !row.lastLoginAt).length,
    }),
    [rows],
  );

  async function addMember(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setAdding(true);
    try {
      await apiMutate("POST", "/org/members", { schema: OrgMemberResponseSchema, body: { email, role } });
      setEmail("");
      setFeedback("Member added to the organization. They can sign in immediately with their existing FERON account.");
      await queryClient.invalidateQueries({ queryKey: ["org", "members"] });
      await queryClient.invalidateQueries({ queryKey: ["org", "audit-logs"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "The member could not be added.");
    } finally {
      setAdding(false);
    }
  }

  async function changeRole(membershipId: string, nextRole: Role) {
    setError(null);
    setFeedback(null);
    try {
      await apiMutate("PATCH", `/org/members/${membershipId}/role`, {
        schema: OrgMemberResponseSchema,
        body: { role: nextRole },
      });
      setFeedback("Member role updated.");
      await queryClient.invalidateQueries({ queryKey: ["org", "members"] });
      await queryClient.invalidateQueries({ queryKey: ["org", "audit-logs"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "The member role could not be updated.");
    }
  }

  return (
    <ResponsiveContainer size="wide" className="admin-board">
      <PageHeader
        eyebrow="User & team management"
        title="Users and teams"
        description="Invite existing FERON users, assign role-based permissions, and review who owns which assets and work."
      />

      <div className="stack">
        {feedback ? <p className="workspace-success" role="status">{feedback}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}

        <div className="workspace-summary-tiles">
          <div className="workspace-summary-tile"><strong>{summary.total}</strong><span>Organization members</span></div>
          <div className="workspace-summary-tile"><strong>{summary.admins}</strong><span>Administrators</span></div>
          <div className="workspace-summary-tile"><strong>{summary.verified}</strong><span>Verified email</span></div>
          <div className="workspace-summary-tile"><strong>{summary.notSeen}</strong><span>No recorded sign-in</span></div>
        </div>

        {canManage ? (
          <Card title="Invite a registered user" headerAction={<UserPlus size={18} aria-hidden="true" />}>
            <form className="row" style={{ alignItems: "flex-end", flexWrap: "nowrap" }} onSubmit={(event) => void addMember(event)}>
              <div style={{ flex: "1 1 16rem" }}>
                <Input
                  label="User email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
              <div style={{ flex: "0 1 16rem" }}>
                <Select label="Role" value={role} options={ROLES.map((item) => ({ value: item, label: item }))} onChange={(event) => setRole(event.target.value as Role)} />
              </div>
              <Button type="submit" loading={adding}>Add member</Button>
            </form>
            <p className="workspace-muted">{ROLE_NOTES[role]} The person must already have a FERON account.</p>
          </Card>
        ) : null}

        <Card
          title={`Members · ${filtered.length}`}
          headerAction={
            <div className="row" style={{ alignItems: "center", gap: "var(--space-2)", flexWrap: "nowrap" }}>
              <label className="workspace-search" style={{ flex: "0 1 14rem", minWidth: "10rem" }}>
                <Search size={17} aria-hidden="true" />
                <span className="sr-only">Search members</span>
                <input
                  className="control"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, email or role"
                />
              </label>
              <Users size={18} aria-hidden="true" />
            </div>
          }
        >
          {workspace.members.isPending ? (
            <LoadingIndicator label="Loading organization members" />
          ) : filtered.length ? (
            <>
              <div className="workspace-table-desktop">
                <table className="schema-table">
                  <thead>
                    <tr>
                      <th scope="col">Member</th>
                      <th scope="col">Role</th>
                      <th scope="col">Email verified</th>
                      <th scope="col">Last sign-in</th>
                      <th scope="col">Assigned assets</th>
                      <th scope="col">Open work</th>
                      <th scope="col">Access history</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((row) => (
                      <tr key={row.membershipId}>
                        <td>
                          <strong>{row.fullName}</strong>
                          <br />
                          <small className="workspace-muted">{row.email}</small>
                        </td>
                        <td>
                          {canManage ? (
                            <Select
                                compact
                                hideLabel
                                label={`Role for ${row.email}`}
                                value={row.role}
                                options={ROLES.map((item) => ({ value: item, label: item }))}
                                onChange={(event) => void changeRole(row.membershipId, event.target.value as Role)}
                              />
                          ) : (
                            <Badge tone="neutral">{row.role}</Badge>
                          )}
                        </td>
                        <td><Badge tone={row.verified ? "success" : "warning"}>{row.verified ? "Verified" : "Pending"}</Badge></td>
                        <td>{workspace.canViewAudit ? formatDateTime(row.lastLoginAt) : "Audit visibility required"}</td>
                        <td>{row.assets}</td>
                        <td>{row.openOrders}</td>
                        <td>
                          {workspace.canViewAudit ? `${row.signIns} sign-in${row.signIns === 1 ? "" : "s"} recorded` : "—"}
                          <br />
                          <small className="workspace-muted">Joined {formatDate(row.joinedAt)}</small>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="workspace-mobile-list">
                {filtered.map((row) => (
                  <article className="workspace-mobile-card" key={row.membershipId}>
                    <div className="workspace-card-heading">
                      <strong>{row.fullName}</strong>
                      <Badge tone={row.verified ? "success" : "warning"}>{row.verified ? "Verified" : "Pending"}</Badge>
                    </div>
                    <span className="workspace-muted">{row.email}</span>
                    <dl className="workspace-details workspace-details--compact">
                      <div><dt>Last sign-in</dt><dd>{workspace.canViewAudit ? formatDateTime(row.lastLoginAt) : "Audit visibility required"}</dd></div>
                      <div><dt>Assigned assets</dt><dd>{row.assets}</dd></div>
                      <div><dt>Open work</dt><dd>{row.openOrders}</dd></div>
                      <div><dt>Joined</dt><dd>{formatDate(row.joinedAt)}</dd></div>
                    </dl>
                    {canManage ? (
                      <Select
                        label="Role"
                        value={row.role}
                        options={ROLES.map((item) => ({ value: item, label: item }))}
                        onChange={(event) => void changeRole(row.membershipId, event.target.value as Role)}
                      />
                    ) : (
                      <Badge tone="neutral">{row.role}</Badge>
                    )}
                  </article>
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              title={search ? "No matching members" : "No organization members"}
              description={search ? "Try a different name, email or role." : "Add a registered user to the organization."}
            />
          )}
        </Card>

        <div className="workspace-callout">
          <strong>Access and audit trail</strong>
          <p>
            <ShieldCheck size={14} aria-hidden="true" /> Every role change and membership addition is written to the
            organization audit log with the acting user, timestamp and request ID.
          </p>
          <p>
            <AlertCircle size={14} aria-hidden="true" /> Account deactivation is not exposed by the FERON API yet. To
            remove access, change the member to VIEWER, or ask a platform administrator to disable the account at the
            deployment level. No deactivation is simulated here.
          </p>
          <p>
            <KeyRound size={14} aria-hidden="true" /> Last sign-in and access counts come from the organization audit log,
            which records the most recent 100 security events. Roles are enforced by the API, not by the interface.
          </p>
          <Link className="workspace-text-link" to="/organization">Open organization access</Link>
        </div>
      </div>
    </ResponsiveContainer>
  );
}
