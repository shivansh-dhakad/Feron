import { Link } from "react-router-dom";
import { Card, EmptyState, ResponsiveContainer } from "../components/ui";

export function NotFoundPage() {
  return (
    <ResponsiveContainer size="narrow">
      <Card padded={false}>
        <EmptyState title="Page not found" description="The page you requested does not exist." action={<Link to="/status">Go to system status</Link>} />
      </Card>
    </ResponsiveContainer>
  );
}
