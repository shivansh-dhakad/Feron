import { Database, RefreshCw } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { formatDateTime, pretty, useAdminWorkspace } from "../lib/admin";

export function AdminAuditPage() {
  const { activeOrganization } = useAuth();
  const workspace = useAdminWorkspace();
  const members = workspace.members.data ?? [];
  const logs = workspace.audit.data ?? [];
  const memberName = (userId: string | null) => members.find((member) => member.userId === userId)?.fullName ?? "System";

  return (
    <ResponsiveContainer size="wide">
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
          ) : logs.length ? (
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
                    {logs.map((log) => (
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
                {logs.map((log) => (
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
              <p className="workspace-muted">Showing the most recent {logs.length} events returned for {activeOrganization?.organizationName ?? "this organization"}.</p>
            </>
          ) : (
            <EmptyState title="No audit events" description="Sign-ins, role changes and work-order transitions appear here." />
          )}
        </Card>
      </div>
    </ResponsiveContainer>
  );
}
