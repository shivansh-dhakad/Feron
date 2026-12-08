import type { Permission } from "@maintiq/contracts";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Card, LoadingIndicator, ResponsiveContainer } from "../components/ui";
import { ForbiddenPage } from "../pages/ForbiddenPage";
import { useAuth } from "./AuthProvider";

interface ProtectedRouteProps {
  children: ReactNode;
  requiredPermission?: Permission;
}

export function ProtectedRoute({ children, requiredPermission }: ProtectedRouteProps) {
  const { isLoading, isAuthenticated, hasPermission } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <ResponsiveContainer size="narrow">
        <Card>
          <LoadingIndicator label="Verifying workspace session" />
        </Card>
      </ResponsiveContainer>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <ForbiddenPage requiredPermission={requiredPermission} />;
  }

  return <>{children}</>;
}
