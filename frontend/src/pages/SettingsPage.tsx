import { Building2, CircleUserRound, Settings2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { Card, PageHeader, ResponsiveContainer } from "../components/ui";

export function SettingsPage() {
  const { activeOrganization, user, hasPermission } = useAuth();
  const canManageMembers = hasPermission("settings:manage_members");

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
      </div>
    </ResponsiveContainer>
  );
}
