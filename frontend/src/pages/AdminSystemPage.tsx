import { useMemo } from "react";
import { Activity, Cpu, Layers, RefreshCw, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer, Skeleton } from "../components/ui";
import {
  formatDateTime,
  modelStats,
  useAdminWorkspace,
} from "../lib/admin";

const COMPONENT_LABELS: Record<string, string> = {
  postgres: "PostgreSQL",
  redis: "Redis",
  qdrant: "Qdrant",
  intelligence: "Intelligence / ML service",
};

const COMPONENT_NOTES: Record<string, string> = {
  postgres: "Primary transactional store for assets, work orders, users and audit logs.",
  redis: "Session cache, response cache and cache-performance time series.",
  qdrant: "Vector store behind manual and procedure retrieval.",
  intelligence: "Python service hosting fault classification and the investigation pipeline.",
};

export function AdminSystemPage() {
  const workspace = useAdminWorkspace();
  const { readiness, cache } = workspace;

  const diagnostics = workspace.diagnostics.data ?? [];
  const models = useMemo(() => modelStats(diagnostics), [diagnostics]);

  const totals = cache.data?.totals;

  return (
    <ResponsiveContainer size="wide" className="admin-board">
      <PageHeader
        eyebrow="System administration"
        title="System health center"
        description="FERON is an AI-powered system, so it needs monitoring like one. This is the live health of the platform itself, not the plant."
        actions={
          <Button variant="secondary" leadingIcon={<RefreshCw size={16} aria-hidden="true" />} onClick={workspace.refresh}>
            Refresh checks
          </Button>
        }
      />

      <div className="stack">
        <Card title="Component health" headerAction={<Activity size={18} aria-hidden="true" />}>
          {readiness.isPending ? (
            <div className="stack" aria-busy="true">
              <Skeleton height="4rem" />
              <Skeleton height="10rem" />
            </div>
          ) : readiness.isError ? (
            <ErrorState
              title="Readiness unavailable"
              description="The API health endpoint could not be reached, so dependency state cannot be reported."
              action={<Button variant="secondary" onClick={() => void readiness.refetch()}>Retry</Button>}
            />
          ) : readiness.data ? (
            <div className="stack">
              <div className="workspace-card-heading">
                <ShieldCheck size={18} aria-hidden="true" />
                <strong>{readiness.data.service} · v{readiness.data.version}</strong>
                <Badge tone={readiness.data.status === "ready" ? "success" : "danger"}>
                  {readiness.data.status === "ready" ? "Ready" : "Not ready"}
                </Badge>
              </div>
              <ul className="workspace-status-list" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(14rem, 1fr))", width: "100%", gap: "var(--space-3)" }}>
                {readiness.data.checks.map((check) => (
                  <li key={check.name}>
                    <span className={`workspace-status-dot workspace-status-dot--${check.status}`} aria-hidden="true" />
                    <div>
                      <strong>{COMPONENT_LABELS[check.name] ?? check.name}</strong>
                      <br />
                      <small className="workspace-muted">{COMPONENT_NOTES[check.name] ?? "Platform dependency"}</small>
                    </div>
                    <span>
                      {check.status === "up"
                        ? `${check.latencyMs?.toFixed(0) ?? "—"} ms`
                        : check.error ?? "Unavailable"}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="workspace-muted">
                Latency values are returned by live dependency probes. A down dependency is shown as down; nothing is
                masked.
              </p>
            </div>
          ) : null}
        </Card>

        <div className="grid grid--2">
          <Card title="Fault model deployment" headerAction={<Cpu size={18} aria-hidden="true" />}>
            {workspace.diagnostics.isPending ? (
              <LoadingIndicator label="Reading model usage" />
            ) : models.runs ? (
              <div className="stack">
                <div className="workspace-summary-tiles">
                  <div className="workspace-summary-tile"><strong>{models.runs}</strong><span>Inference runs</span></div>
                  <div className="workspace-summary-tile"><strong>{models.completed}</strong><span>Completed</span></div>
                  <div className="workspace-summary-tile"><strong>{models.failed}</strong><span>Failed</span></div>
                  <div className="workspace-summary-tile">
                    <strong>{models.averageLatencyMs === null ? "—" : `${models.averageLatencyMs.toFixed(0)} ms`}</strong>
                    <span>Average inference</span>
                  </div>
                </div>
                {models.versions.length ? (
                  <ul className="workspace-record-list">
                    {models.versions.map((version) => (
                      <li key={version.version}>
                        <div>
                          <strong>{version.version}</strong>
                          <small>Model version reported by the prediction response</small>
                        </div>
                        <span>{version.count} runs</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="workspace-muted">
                    Model version is only present on predictions scored after the model registry started reporting it.
                  </p>
                )}
                <p className="workspace-muted">
                  Latest scored fault:{" "}
                  <strong>{models.latestFault ?? "None"}</strong> ·{" "}
                  {formatDateTime(models.latestRunAt)}
                </p>
                <p className="workspace-muted">
                  Deployment status is derived from live inference results. A model registry endpoint is not exposed by the
                  current API, so no editable deployment controls are shown.
                </p>
              </div>
            ) : (
              <EmptyState title="No inference runs recorded" description="Run a diagnostic to capture model version and latency." />
            )}
          </Card>

          <Card title="Redis cache performance" headerAction={<Layers size={18} aria-hidden="true" />}>
            {cache.isPending ? (
              <LoadingIndicator label="Reading cache metrics" />
            ) : totals ? (
              <div className="stack">
                <div className="workspace-summary-tiles">
                  <div className="workspace-summary-tile"><strong>{totals.hitRate.toFixed(1)}%</strong><span>Hit rate</span></div>
                  <div className="workspace-summary-tile"><strong>{totals.averageCacheLatencyMs.toFixed(1)} ms</strong><span>Average latency</span></div>
                  <div className="workspace-summary-tile"><strong>{totals.requestVolume}</strong><span>Requests (24 h)</span></div>
                  <div className="workspace-summary-tile"><strong>{totals.errors}</strong><span>Cache errors</span></div>
                </div>
                <ul className="workspace-record-list">
                  <li><div><strong>Avoided provider calls</strong><small>Requests served from cache</small></div><span>{totals.avoidedProviderCalls}</span></li>
                  <li><div><strong>Evictions</strong><small>Entries removed under pressure</small></div><span>{totals.evictions}</span></li>
                  <li><div><strong>Source</strong><small>Measurement basis</small></div><span>{cache.data?.source ?? "redis"}</span></li>
                </ul>
                <Link className="workspace-text-link" to="/analytics/cache">Open cache analytics</Link>
              </div>
            ) : (
              <EmptyState
                title={cache.data?.available === false ? "Cache metrics unavailable" : "No cache measurements"}
                description="Redis metrics are collected over time and appear after the platform serves traffic."
              />
            )}
          </Card>
        </div>

        <div className="stack">
          <p className="workspace-footnote">
            The system health center reports live dependency probes, cache counters, document ingestion state and model
            versions recorded on inference results. It does not estimate the values it cannot measure.
          </p>
        </div>
      </div>
    </ResponsiveContainer>
  );
}
