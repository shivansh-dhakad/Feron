import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { PublicLayout } from "./components/landing/PublicLayout";
import { AppShell } from "./components/layout/AppShell";
import { LoadingIndicator } from "./components/ui";
import { DocumentationPage } from "./pages/DocumentationPage";
import { GetStartedPage } from "./pages/GetStartedPage";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PublicInfoPage } from "./pages/PublicInfoPage";
import { StatusPage } from "./pages/StatusPage";
import { ThemeProvider } from "./theme/ThemeProvider";

// Dev-only route: the DEV guard lets the bundler drop this module from production builds.
const DesignSystemPage = import.meta.env.DEV
  ? lazy(() => import("./pages/DesignSystemPage").then((m) => ({ default: m.DesignSystemPage })))
  : null;

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 10_000, refetchOnWindowFocus: false } },
});

const CONTACT_ITEMS = [
  {
    heading: "Engineering & Deployment Inquiries",
    body: "For plant onboarding, custom sensor connectors, or self-hosted Docker Compose deployments, contact your MaintIQ workspace administrator or review the deployment setup guide at /get-started.",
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
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<LandingPage />} />
            <Route path="docs" element={<DocumentationPage />} />
            <Route path="login" element={<LoginPage />} />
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
            {DesignSystemPage ? (
              <Route path="design-system" element={<Suspense fallback={<LoadingIndicator />}><DesignSystemPage /></Suspense>} />
            ) : null}
          </Route>
        </Routes>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
