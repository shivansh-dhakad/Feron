import { useQuery } from "@tanstack/react-query";
import { Activity, Building2, CircleUserRound, Cpu, Settings2, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { apiGet } from "../lib/api";

const ReadinessSchema = z.object({
  status: z.enum(["ready", "not_ready"]),
  service: z.string(),
  version: z.string(),
  checks: z.array(z.object({
    name: z.string(),
    status: z.enum(["up", "down"]),
    latencyMs: z.number().nullable(),
    error: z.string().optional(),
  })),
});

export function SettingsPage() {
  const { activeOrganization, user, hasPermission } = useAuth();
  const canManageMembers = hasPermission("settings:manage_members");
  const query = useQuery({
    queryKey: ["workspace", "system-readiness"],
    queryFn: async ({ signal }) => {
      const response = await apiGet("/health/ready", {
        schema: z.object({ success: z.literal(true), data: ReadinessSchema }).passthrough(),
        acceptStatuses: [503],
        signal,
      });
      return response.data;
    },
    refetchInterval: 30_000,
  });

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Workspace configuration" title="Settings" description="Manage personal and organization access, and review live service configuration and readiness." />
      <div className="stack">
        <div className="grid grid--2">
          <Card title="User profile" headerAction={<CircleUserRound size={18} aria-hidden="true" />}>
            <div className="stack"><p><strong>{user?.fullName ?? "Signed-in user"}</strong><br /><span className="workspace-muted">{user?.email}</span></p><Link className="btn btn--secondary" to="/profile">Manage profile and sessions</Link></div>
          </Card>
          <Card title="Organization access" headerAction={<Building2 size={18} aria-hidden="true" />}>
            <div className="stack"><p><strong>{activeOrganization?.organizationName}</strong><br /><span className="workspace-muted">Current role: {activeOrganization?.role}</span></p><Link className="btn btn--secondary" to="/organization">Organization settings and user management</Link>{canManageMembers ? <p className="workspace-muted">Your role can add organization members and update membership roles.</p> : null}</div>
          </Card>
        </div>
        <Card title="System configuration" headerAction={<Settings2 size={18} aria-hidden="true" />}>
          <div className="stack">
            <div className="workspace-callout"><strong>LLM provider configuration</strong><p>Provider credentials and model selection are currently deployment-managed through the intelligence service environment. This API does not expose a secure organization-level provider configuration endpoint, so no editable values are shown here.</p></div>
            <div className="workspace-callout"><strong>Application settings</strong><p>Organization isolation, role permissions, and session security are enforced by the API. Contact your platform administrator to change deployment-wide variables.</p></div>
          </div>
        </Card>
        <Card title="Live service readiness" headerAction={<Cpu size={18} aria-hidden="true" />}>
          {query.isPending ? <LoadingIndicator label="Checking service readiness" /> : query.isError ? <ErrorState title="Readiness data unavailable" description="The API health endpoint could not be reached." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /> : query.data?.checks.length ? (
            <div className="stack">
              <div className="workspace-card-heading"><Activity size={18} aria-hidden="true" /><strong>{query.data.service} · v{query.data.version}</strong><Badge tone={query.data.status === "ready" ? "success" : "warning"}>{query.data.status.replaceAll("_", " ")}</Badge></div>
              <ul className="workspace-status-list">{query.data.checks.map((check) => <li key={check.name}><span className={`workspace-status-dot workspace-status-dot--${check.status}`} aria-hidden="true" /><strong>{check.name}</strong><span>{check.status === "up" ? `${check.latencyMs?.toFixed(0) ?? "—"} ms` : check.error ?? "Unavailable"}</span></li>)}</ul>
              <p className="workspace-footnote"><ShieldCheck size={14} aria-hidden="true" />Status and latency values are returned by live dependency probes, not sample statistics.</p>
            </div>
          ) : <EmptyState title="No readiness checks returned" description="The API did not report service dependency measurements." />}
        </Card>
      </div>
    </ResponsiveContainer>
  );
}
