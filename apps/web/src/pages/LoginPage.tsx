import { Link } from "react-router-dom";
import { Lock, ShieldAlert } from "lucide-react";
import { Badge, Card, Input, PageHeader, ResponsiveContainer } from "../components/ui";

export function LoginPage() {
  return (
    <div className="subpage-wrap">
      <ResponsiveContainer size="narrow">
        <PageHeader
          eyebrow="Workspace Access"
          title="Sign in to MaintIQ"
          description="Organization-scoped access to asset diagnostics, technical manuals, and investigation reports."
        />

        <Card title="Authentication status" headerAction={<Badge tone="info">Phase 2 Public Release</Badge>}>
          <div className="stack">
            <div className="comparison-item" role="status">
              <ShieldAlert size={18} className="comparison-item__icon comparison-item__icon--accent" aria-hidden="true" />
              <div>
                <h3 className="comparison-item__title">Workspace sign-in is scheduled for the Auth &amp; RBAC phase</h3>
                <p className="comparison-item__desc">
                  To enforce role-based authorization and organization-level data isolation without
                  simulated credentials, login submission remains disabled until tenant authentication
                  is wired to PostgreSQL.
                </p>
              </div>
            </div>

            <form className="stack" aria-label="Sign in preview (authentication pending)" onSubmit={(e) => e.preventDefault()}>
              <Input
                label="Work email"
                type="email"
                placeholder="engineer@plant-org.example"
                disabled
                hint="Enabled once organization authentication is configured."
              />
              <Input
                label="Password"
                type="password"
                placeholder="Configured per organization"
                disabled
              />
              <div className="row">
                <button type="button" className="btn btn--primary" disabled aria-disabled="true">
                  <Lock size={16} aria-hidden="true" />
                  Sign in unavailable in Phase 2
                </button>
                <Link to="/status" className="btn btn--secondary">
                  Check system status
                </Link>
                <Link to="/" className="btn btn--ghost">
                  Back to landing page
                </Link>
              </div>
            </form>
          </div>
        </Card>
      </ResponsiveContainer>
    </div>
  );
}
