import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { NotFoundPage } from "./pages/NotFoundPage";
import { StatusPage } from "./pages/StatusPage";
import { LoadingIndicator } from "./components/ui";
import { ThemeProvider } from "./theme/ThemeProvider";

// Dev-only route: the DEV guard lets the bundler drop this module from production builds.
const DesignSystemPage = import.meta.env.DEV
  ? lazy(() => import("./pages/DesignSystemPage").then((m) => ({ default: m.DesignSystemPage })))
  : null;

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 10_000, refetchOnWindowFocus: false } },
});

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Navigate to="/status" replace />} />
            <Route path="status" element={<StatusPage />} />
            {DesignSystemPage ? (
              <Route path="design-system" element={<Suspense fallback={<LoadingIndicator />}><DesignSystemPage /></Suspense>} />
            ) : null}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
