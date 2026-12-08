import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { ProtectedRoute } from "./auth/ProtectedRoute";
import { PublicLayout } from "./components/landing/PublicLayout";
import { AppShell } from "./components/layout/AppShell";
import { LoadingIndicator } from "./components/ui";
import { DocumentationPage } from "./pages/DocumentationPage";
import { ForbiddenPage } from "./pages/ForbiddenPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { GetStartedPage } from "./pages/GetStartedPage";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { OrganizationAccessPage } from "./pages/OrganizationAccessPage";
import { ProfilePage } from "./pages/ProfilePage";
import { PublicInfoPage } from "./pages/PublicInfoPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { StatusPage } from "./pages/StatusPage";
import { UnauthorizedPage } from "./pages/UnauthorizedPage";
import { VerifyEmailPage } from "./pages/VerifyEmailPage";
import { ThemeProvider } from "./theme/ThemeProvider";

const CacheAnalyticsPage = lazy(() => import("./pages/CacheAnalyticsPage").then((m) => ({ default: m.CacheAnalyticsPage })));
const WorkspaceDashboardPage = lazy(() => import("./pages/WorkspaceDashboardPage").then((m) => ({ default: m.WorkspaceDashboardPage })));
const MachinesPage = lazy(() => import("./pages/MachinesPages").then((m) => ({ default: m.MachinesPage })));
const MachineDetailPage = lazy(() => import("./pages/MachinesPages").then((m) => ({ default: m.MachineDetailPage })));
const DiagnosticsPage = lazy(() => import("./pages/DiagnosticsPage").then((m) => ({ default: m.DiagnosticsPage })));
const InvestigationsPage = lazy(() => import("./pages/InvestigationsPage").then((m) => ({ default: m.InvestigationsPage })));
const KnowledgeExplorerPage = lazy(() => import("./pages/KnowledgeExplorerPage").then((m) => ({ default: m.KnowledgeExplorerPage })));
const MaintenanceHistoryPage = lazy(() => import("./pages/MaintenanceHistoryPage").then((m) => ({ default: m.MaintenanceHistoryPage })));
const ReportsPage = lazy(() => import("./pages/ReportsPage").then((m) => ({ default: m.ReportsPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })));

// Dev-only route: the DEV guard lets the bundler drop this module from production builds.
const DesignSystemPage = import.meta.env.DEV
  ? lazy(() => import("./pages/DesignSystemPage").then((m) => ({ default: m.DesignSystemPage })))
  : null;

function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: 10_000, refetchOnWindowFocus: false } },
  });
}

const CONTACT_ITEMS = [
  {
    heading: "Engineering & Deployment Inquiries",
    body: "For plant onboarding, custom sensor connectors, or deployment planning, contact your MaintIQ workspace administrator or review the setup guide at /get-started.",
  },
  {
    heading: "Platform Operations",
    body: "Live API, PostgreSQL, Redis, Qdrant, and FastAPI readiness status is publicly observable at /status.",
  },
] as const;

const PRIVACY_ITEMS = [
  {
    heading: "Organization-Level Data Isolation",
    body: "MaintIQ scopes uploaded technical manuals, machine telemetry, and historical failure records to their owning organization across PostgreSQL and Qdrant vector collections.",
  },
  {
    heading: "Zero Secret Exposure & Structured Auditing",
    body: "Logs automatically redact secrets and API keys while preserving request IDs for diagnostic traceability.",
  },
] as const;

const TERMS_ITEMS = [
  {
    heading: "Advisory Diagnostics Only",
    body: "MaintIQ provides evidence-backed fault investigations and maintenance recommendations for review by qualified personnel. Autonomous execution of physical machine operations is strictly prohibited.",
  },
  {
    heading: "Evidence & Citation Governance",
    body: "Technical claims derived from retrieved plant documentation require source citations, and retrieved content is processed as untrusted input.",
  },
] as const;

export function App() {
  const [queryClient] = useState(createQueryClient);

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Suspense fallback={<LoadingIndicator />}>
            <Routes>
            <Route element={<PublicLayout />}>
              <Route index element={<LandingPage />} />
              <Route path="docs" element={<DocumentationPage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route path="verify-email" element={<VerifyEmailPage />} />
              <Route path="forgot-password" element={<ForgotPasswordPage />} />
              <Route path="reset-password" element={<ResetPasswordPage />} />
              <Route path="unauthorized" element={<UnauthorizedPage />} />
              <Route path="forbidden" element={<ForbiddenPage />} />
              <Route path="get-started" element={<GetStartedPage />} />
              <Route
                path="contact"
                element={
                  <PublicInfoPage
                    eyebrow="Contact"
                    title="Contact MaintIQ"
                    description="Deployment support, architecture guidance, and live readiness resources."
                    items={CONTACT_ITEMS}
                  />
                }
              />
              <Route
                path="privacy"
                element={
                  <PublicInfoPage
                    eyebrow="Governance"
                    title="Privacy & Data Isolation"
                    description="How MaintIQ isolates industrial telemetry, technical manuals, and audit logs."
                    items={PRIVACY_ITEMS}
                  />
                }
              />
              <Route
                path="terms"
                element={
                  <PublicInfoPage
                    eyebrow="Governance"
                    title="Operational Terms & Safety Boundaries"
                    description="Engineering boundaries governing advisory fault investigations."
                    items={TERMS_ITEMS}
                  />
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            <Route element={<AppShell />}>
              <Route path="status" element={<StatusPage />} />
              <Route path="dashboard" element={<ProtectedRoute requiredPermission="machines:read"><WorkspaceDashboardPage /></ProtectedRoute>} />
              <Route path="machines" element={<ProtectedRoute requiredPermission="machines:read"><MachinesPage /></ProtectedRoute>} />
              <Route path="machines/:id" element={<ProtectedRoute requiredPermission="machines:read"><MachineDetailPage /></ProtectedRoute>} />
              <Route path="diagnostics" element={<ProtectedRoute requiredPermission="diagnostics:read"><DiagnosticsPage /></ProtectedRoute>} />
              <Route path="investigations" element={<ProtectedRoute requiredPermission="investigations:read"><InvestigationsPage /></ProtectedRoute>} />
              <Route path="knowledge" element={<ProtectedRoute requiredPermission="documents:read"><KnowledgeExplorerPage /></ProtectedRoute>} />
              <Route path="maintenance" element={<ProtectedRoute requiredPermission="machines:read"><MaintenanceHistoryPage /></ProtectedRoute>} />
              <Route path="reports" element={<ProtectedRoute requiredPermission="reports:read"><ReportsPage /></ProtectedRoute>} />
              <Route path="settings" element={<ProtectedRoute requiredPermission="settings:read"><SettingsPage /></ProtectedRoute>} />
              <Route
                path="analytics/cache"
                element={
                  <ProtectedRoute requiredPermission="reports:read">
                    <CacheAnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="organization"
                element={
                  <ProtectedRoute requiredPermission="settings:read">
                    <OrganizationAccessPage />
                  </ProtectedRoute>
                }
              />
              {DesignSystemPage ? (
                <Route path="design-system" element={<Suspense fallback={<LoadingIndicator />}><DesignSystemPage /></Suspense>} />
              ) : null}
            </Route>
            </Routes>
          </Suspense>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
