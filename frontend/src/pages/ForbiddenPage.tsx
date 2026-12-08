import type { Permission } from "@maintiq/contracts";
import { Link } from "react-router-dom";
import { Card, ErrorState, ResponsiveContainer } from "../components/ui";

export function ForbiddenPage({ requiredPermission }: { requiredPermission?: Permission }) {
  return (
    <div className="subpage-wrap">
      <ResponsiveContainer size="narrow">
        <Card padded={false}>
          <ErrorState
            title="Access forbidden (403)"
            description={
              requiredPermission
                ? `Your active organization role does not grant the "${requiredPermission}" permission required for this view.`
                : "Your active organization role does not permit access to this resource."
            }
            action={
              <>
                <Link to="/profile" className="btn btn--primary">
                  View profile &amp; roles
                </Link>
                <Link to="/status" className="btn btn--secondary">
                  System status
                </Link>
              </>
            }
          />
        </Card>
      </ResponsiveContainer>
    </div>
  );
}
