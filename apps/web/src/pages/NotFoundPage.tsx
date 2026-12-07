import { Link } from "react-router-dom";
import { Card, EmptyState, ResponsiveContainer } from "../components/ui";

export function NotFoundPage() {
  return (
    <div className="subpage-wrap">
      <ResponsiveContainer size="narrow">
        <Card padded={false}>
          <EmptyState
            title="Page not found"
            description="The page you requested does not exist."
            action={
              <div className="row">
                <Link to="/" className="btn btn--primary">Go to landing page</Link>
                <Link to="/status" className="btn btn--secondary">System status</Link>
              </div>
            }
          />
        </Card>
      </ResponsiveContainer>
    </div>
  );
}
