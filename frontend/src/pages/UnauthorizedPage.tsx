import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { Card, EmptyState, ResponsiveContainer } from "../components/ui";

export function UnauthorizedPage() {
  return (
    <div className="subpage-wrap">
      <ResponsiveContainer size="narrow">
        <Card padded={false}>
          <EmptyState
            icon={<Lock size={36} aria-hidden="true" />}
            title="Authentication required (401)"
            description="Your session has expired or you are not signed in. Sign in to access MaintIQ workspace resources."
            action={
              <>
                <Link to="/login" className="btn btn--primary">
                  Sign in
                </Link>
                <Link to="/" className="btn btn--secondary">
                  Public overview
                </Link>
              </>
            }
          />
        </Card>
      </ResponsiveContainer>
    </div>
  );
}
