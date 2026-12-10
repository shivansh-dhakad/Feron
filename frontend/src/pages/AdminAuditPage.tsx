import { Database, RefreshCw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { formatDateTime, pretty, useAdminWorkspace } from "../lib/admin";

export function AdminAuditPage() {
  const { activeOrganization } = useAuth();
  const workspace = useAdminWorkspace();
  const members = workspace.members.data ?? [];
  const logs = workspace.audit.data ?? [];
  const memberName = (userId: string | null) => members.find((member) => member.userId === userId)?.fullName ?? "System";
  const [search, setSearch] = useState("");
  const filtered = useMemo(
    () =>
      logs.filter((log) => {
        const needle = search.trim().toLowerCase();
        if (!needle) return true;
        return `${log.action} ${memberName(log.userId)} ${log.resourceType ?? ""} ${log.resourceId ?? ""} ${log.ipAddress ?? ""}`
          .toLowerCase()
          .includes(needle);
      }),
    [logs, search],
  );

  return (
    <ResponsiveContainer size="wide" className="admin-board">
      <PageHeader
        eyebrow="Administration"
        title="Audit logs"
        description="Security and administration events for the active organization."
        actions={
          <Button variant="secondary" leadingIcon={<RefreshCw size={16} aria-hidden="true" />} loading={workspace.audit.isFetching} onClick={() => void workspace.audit.refetch()}>
            Refresh
          </Button>
        }
      />
      <div className="stack">
        <div className="admin-toolbar">
          <label className="workspace-search" style={{ flex: "1 1 18rem" }}>
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Filter audit events</span>
            <input
              className="control"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filter by actor, action, or session ID..."
            />
          </label>
          <span className="font-mono text-sm text-muted tabular-nums">Showing {filtered.length} of {logs.length} security events</span>
        </div>
        <Card title="Organization audit trail" headerAction={<Database size={18} aria-hidden="true" />}>
          {!workspace.canViewAudit ? (
            <EmptyState title="Audit visibility required" description="Only the ADMIN role can read the organization audit trail." />
          ) : workspace.audit.isPending ? (
            <LoadingIndicator label="Loading audit events" />
          ) : workspace.audit.isError ? (
            <ErrorState
              title="Audit events unavailable"
              description="The audit endpoint could not be reached. No events are replaced with sample rows."
              action={<Button variant="secondary" onClick={() => void workspace.audit.refetch()}>Retry</Button>}
            />
          ) : filtered.length ? (
            <>
              <div className="workspace-table-desktop">
                <table className="rel-table">
                  <thead>
                    <tr>
                      <th scope="col">Timestamp</th>
                      <th scope="col">Action</th>
                      <th scope="col">Actor</th>
                      <th scope="col">Resource</th>
                      <th scope="col">Outcome</th>
                      <th scope="col">IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((log) => (
                      <tr key={log.id}>
                        <td>{formatDateTime(log.createdAt)}</td>
                        <td><code>{log.action}</code></td>
                        <td>{memberName(log.userId)}</td>
                        <td>{log.resourceType ? `${pretty(log.resourceType)}${log.resourceId ? ` · ${log.resourceId.slice(0, 8)}` : ""}` : "—"}</td>
                        <td>
                          <Badge tone={log.outcome === "success" ? "success" : log.outcome === "denied" ? "warning" : "danger"}>
                            {log.outcome}
                          </Badge>
                        </td>
                        <td><code>{log.ipAddress ?? "—"}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="workspace-mobile-list">
                {filtered.map((log) => (
                  <article className="workspace-mobile-card" key={log.id}>
                    <div className="workspace-card-heading">
                      <strong>{pretty(log.action)}</strong>
                      <Badge tone={log.outcome === "success" ? "success" : log.outcome === "denied" ? "warning" : "danger"}>
                        {log.outcome}
                      </Badge>
                    </div>
                    <span className="workspace-muted">{memberName(log.userId)} · {formatDateTime(log.createdAt)}</span>
                    <small>{log.resourceType ? pretty(log.resourceType) : "No resource recorded"} · {log.ipAddress ?? "IP not recorded"}</small>
                  </article>
                ))}
              </div>
              <p className="workspace-muted">Showing the most recent {filtered.length} events returned for {activeOrganization?.organizationName ?? "this organization"}.</p>
              <div className="px-4 py-2 bg-surface-container-lowest border-t border-outline-variant">
                <span className="text-sm text-muted tabular-nums">Showing {filtered.length} of {logs.length} security events</span>
              </div>
            </>
          ) : (
            <EmptyState title="No audit events" description="Sign-ins, role changes and work-order transitions appear here." />
          )}
        </Card>
      </div>
    </ResponsiveContainer>
  );
}
