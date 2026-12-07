import { CheckCircle2, Database, RefreshCw, Server, Cpu, XCircle, Layers } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, Button, Card, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer, Skeleton } from "../components/ui";
import { ApiClientError } from "../lib/api";
import { useReadiness } from "../lib/health";

const ICONS: Record<string, ReactNode> = {
  postgres: <Database size={20} aria-hidden="true" />,
  redis: <Layers size={20} aria-hidden="true" />,
  qdrant: <Server size={20} aria-hidden="true" />,
  intelligence: <Cpu size={20} aria-hidden="true" />,
};

const LABELS: Record<string, string> = {
  postgres: "PostgreSQL",
  redis: "Redis",
  qdrant: "Qdrant",
  intelligence: "Intelligence service",
};

function describeError(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.kind === "network") return "The MaintIQ API could not be reached. Confirm the API process is running and the dev proxy target is correct.";
    if (error.kind === "timeout") return "The MaintIQ API did not respond in time.";
    return error.message;
  }
  return "An unexpected error occurred while loading system status.";
}

export function StatusPage() {
  const { data, error, isPending, isFetching, refetch } = useReadiness();

  return (
    <ResponsiveContainer>
      <PageHeader
        eyebrow="Platform"
        title="System status"
        description="Live readiness of the application API and the services it depends on."
        actions={
          <Button variant="secondary" leadingIcon={<RefreshCw size={16} aria-hidden="true" />} loading={isFetching && !isPending} onClick={() => void refetch()}>
            Refresh
          </Button>
        }
      />

      {isPending ? (
        <div aria-busy="true">
          <LoadingIndicator label="Checking services" />
          <div className="grid grid--2" style={{ marginTop: "var(--space-4)" }}>
            {[0, 1, 2, 3].map((i) => (
              <Card key={i}><Skeleton width="50%" height="1.25rem" /><div style={{ height: 12 }} /><Skeleton height="0.875rem" /></Card>
            ))}
          </div>
        </div>
      ) : error ? (
        <Card>
          <ErrorState
            title="Status unavailable"
            description={describeError(error)}
            action={<Button variant="secondary" onClick={() => void refetch()}>Try again</Button>}
          />
        </Card>
      ) : data ? (
        <div className="stack">
          <Card>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <div className="row">
                {data.status === "ready" ? <CheckCircle2 size={24} aria-hidden="true" color="var(--color-success)" /> : <XCircle size={24} aria-hidden="true" color="var(--color-danger)" />}
                <div>
                  <h2 className="card__title">{data.status === "ready" ? "All systems ready" : "One or more dependencies are down"}</h2>
                  <p className="dep__meta">{data.service} v{data.version}</p>
                </div>
              </div>
              <Badge tone={data.status === "ready" ? "success" : "danger"}>{data.status === "ready" ? "Ready" : "Not ready"}</Badge>
            </div>
          </Card>

          <ul className="grid grid--2" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {data.checks.map((c) => (
              <li key={c.name}>
                <Card className="dep">
                  <div className="dep__top">
                    <h3 className="dep__name">{ICONS[c.name]}{LABELS[c.name] ?? c.name}</h3>
                    <Badge tone={c.status === "up" ? "success" : "danger"}>{c.status === "up" ? "Up" : "Down"}</Badge>
                  </div>
                  <p className="dep__meta">{c.status === "up" ? `Latency ${c.latencyMs} ms` : c.error ?? "No detail available"}</p>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </ResponsiveContainer>
  );
}
