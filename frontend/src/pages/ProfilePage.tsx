import {
  MessageResponseSchema,
  SessionListResponseSchema,
  UpdateProfileRequestSchema,
} from "@maintiq/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, CheckCircle2, LogOut, Shield, Trash2, User } from "lucide-react";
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

export function ProfilePage() {
  const { user, activeOrganization, memberships, updateProfile, switchOrganization, logout } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [switchingOrg, setSwitchingOrg] = useState(false);

  useEffect(() => {
    if (user?.fullName) setFullName(user.fullName);
  }, [user?.fullName]);

  const sessionsQuery = useQuery({
    queryKey: authKeys.sessions,
    queryFn: async ({ signal }) => {
      const res = await apiGet("/auth/sessions", { schema: SessionListResponseSchema, signal });
      return res.data.sessions;
    },
  });

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileErr(null);
    setProfileMsg(null);
    const parsed = UpdateProfileRequestSchema.safeParse({ fullName });
    if (!parsed.success) {
      setProfileErr(parsed.error.issues[0]?.message ?? "Invalid name");
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile(parsed.data);
      setProfileMsg("Profile updated.");
    } catch (err) {
      setProfileErr(err instanceof ApiClientError ? err.message : "Failed to update profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSwitchOrg(organizationId: string) {
    if (!organizationId || organizationId === activeOrganization?.organizationId) return;
    setSwitchingOrg(true);
    setProfileErr(null);
    try {
      await switchOrganization(organizationId);
      setProfileMsg("Active organization updated.");
    } catch (err) {
      setProfileErr(err instanceof ApiClientError ? err.message : "Failed to switch organization.");
    } finally {
      setSwitchingOrg(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setProfileErr(null);
    try {
      await apiMutate("DELETE", `/auth/sessions/${sessionId}`, { schema: MessageResponseSchema });
      setProfileMsg("Session revoked.");
      await queryClient.invalidateQueries({ queryKey: authKeys.sessions });
    } catch (err) {
      setProfileErr(err instanceof ApiClientError ? err.message : "Unable to revoke this session.");
    }
  }

  async function handleRevokeOthers() {
    setProfileErr(null);
    try {
      await apiMutate("POST", "/auth/sessions/revoke-others", { schema: MessageResponseSchema });
      setProfileMsg("Other sessions revoked.");
      await queryClient.invalidateQueries({ queryKey: authKeys.sessions });
    } catch (err) {
      setProfileErr(err instanceof ApiClientError ? err.message : "Unable to revoke other sessions.");
    }
  }

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  if (!user || !activeOrganization) return null;

  return (
    <ResponsiveContainer>
      <PageHeader
        eyebrow="Account & Security"
        title="User Profile & Active Sessions"
        description="Manage your identity, organization context, granted permissions, and active server-managed sessions."
        actions={
          <div className="row">
            <Link to="/organization" className="btn btn--secondary">
              Organization &amp; RBAC
            </Link>
            <Button
              variant="secondary"
              leadingIcon={<LogOut size={16} aria-hidden="true" />}
              onClick={() => void handleLogout()}
            >
              Sign out
            </Button>
          </div>
        }
      />

      <div className="stack">
        {profileMsg ? (
          <div className="comparison-item" role="status" style={{ borderColor: "var(--color-success)" }}>
            <CheckCircle2 size={18} color="var(--color-success)" aria-hidden="true" />
            <p className="comparison-item__desc">{profileMsg}</p>
          </div>
        ) : null}

        {profileErr ? (
          <div className="comparison-item" role="alert" style={{ borderColor: "var(--color-danger)" }}>
            <p className="comparison-item__desc" style={{ color: "var(--color-danger)" }}>{profileErr}</p>
          </div>
        ) : null}

        <div className="card-grid-2">
          <Card title="Profile Identity" headerAction={<User size={18} aria-hidden="true" />}>
            <form className="stack" onSubmit={(e) => void handleSaveProfile(e)}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="dep__meta">{user.email}</span>
                <Badge tone={user.emailVerified ? "success" : "warning"}>
                  {user.emailVerified ? "Email Verified" : "Unverified"}
                </Badge>
              </div>
              <Input
                label="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              <div>
                <Button type="submit" variant="primary" size="sm" loading={savingProfile}>
                  Save profile
                </Button>
              </div>
            </form>
          </Card>

          <Card title="Organization & Role" headerAction={<Building2 size={18} aria-hidden="true" />}>
            <div className="stack">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <strong>{activeOrganization.organizationName}</strong>
                <Badge tone="info">{activeOrganization.role}</Badge>
              </div>
              <Select
                label="Active organization"
                value={activeOrganization.organizationId}
                disabled={switchingOrg}
                options={memberships.map((m) => ({
                  value: m.organizationId,
                  label: `${m.organizationName} (${m.role})`,
                }))}
                onChange={(e) => void handleSwitchOrg(e.target.value)}
              />
              <div>
                <p className="field__label" style={{ marginBottom: "var(--space-2)" }}>
                  <Shield size={14} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: 6 }} />
                  Effective permissions ({activeOrganization.permissions.length})
                </p>
                <div className="arch-tags">
                  {activeOrganization.permissions.map((perm) => (
                    <span key={perm} className="arch-tag">{perm}</span>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        </div>

        <Card
          title="Active Sessions"
          headerAction={
            <Button variant="secondary" size="sm" onClick={() => void handleRevokeOthers()}>
              Revoke other sessions
            </Button>
          }
        >
          {sessionsQuery.isPending ? (
            <LoadingIndicator label="Loading sessions" />
          ) : sessionsQuery.isError ? (
            <ErrorState title="Sessions unavailable" description="Your active sessions could not be loaded." action={<Button variant="secondary" onClick={() => void sessionsQuery.refetch()}>Retry</Button>} />
          ) : sessionsQuery.data ? (
            sessionsQuery.data.length ? <>
            <div className="workspace-table-desktop">
              <table className="schema-table">
                <thead>
                  <tr>
                    <th scope="col">Session</th>
                    <th scope="col">IP Address</th>
                    <th scope="col">Last Activity</th>
                    <th scope="col">Expires</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sessionsQuery.data.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <code>{s.id.slice(0, 8)}</code>{" "}
                        {s.isCurrent ? <Badge tone="success">Current</Badge> : null}
                      </td>
                      <td><code>{s.ipAddress ?? "unknown"}</code></td>
                      <td>{new Date(s.lastActivityAt).toLocaleString()}</td>
                      <td>{new Date(s.expiresAt).toLocaleString()}</td>
                      <td>
                        {!s.isCurrent ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            leadingIcon={<Trash2 size={14} aria-hidden="true" />}
                            onClick={() => void handleRevokeSession(s.id)}
                          >
                            Revoke
                          </Button>
                        ) : (
                          <span className="dep__meta">Active tab</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="workspace-mobile-list">
              {sessionsQuery.data.map((s) => <article className="workspace-mobile-card" key={s.id}>
                <div className="workspace-card-heading"><strong>Session <code>{s.id.slice(0, 8)}</code></strong>{s.isCurrent ? <Badge tone="success">Current</Badge> : null}</div>
                <dl className="workspace-details workspace-details--compact"><div><dt>IP address</dt><dd>{s.ipAddress ?? "unknown"}</dd></div><div><dt>Last activity</dt><dd>{new Date(s.lastActivityAt).toLocaleString()}</dd></div><div><dt>Expires</dt><dd>{new Date(s.expiresAt).toLocaleString()}</dd></div></dl>
                {!s.isCurrent ? <Button variant="ghost" size="sm" leadingIcon={<Trash2 size={14} aria-hidden="true" />} onClick={() => void handleRevokeSession(s.id)}>Revoke session</Button> : null}
              </article>)}
            </div>
            </> : <EmptyState title="No active sessions" description="No active sessions are currently registered." />
          ) : null}
        </Card>
      </div>
    </ResponsiveContainer>
  );
}
