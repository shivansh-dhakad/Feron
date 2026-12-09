import { useMemo } from "react";
import { Activity, AlertTriangle, BookOpen, Cpu, Database, Layers, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer, Skeleton } from "../components/ui";
import {
  formatDateTime,
  modelStats,
  pretty,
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
  const documents = workspace.documents.data?.items ?? [];
  const logs = workspace.audit.data ?? [];
  const members = workspace.members.data ?? [];
  const models = useMemo(() => modelStats(diagnostics), [diagnostics]);

  const ingestion = useMemo(() => {
    const counts = { READY: 0, PROCESSING: 0, PENDING: 0, FAILED: 0 };
    for (const document of documents) {
      if (document.ingestionStatus === "READY") counts.READY += 1;
      else if (document.ingestionStatus === "PROCESSING") counts.PROCESSING += 1;
      else if (document.ingestionStatus === "FAILED") counts.FAILED += 1;
      else counts.PENDING += 1;
    }
    return counts;
  }, [documents]);

  const memberName = (userId: string | null) => members.find((member) => member.userId === userId)?.fullName ?? "System";
  const totals = cache.data?.totals;

  return (
    <ResponsiveContainer size="wide">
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
              <ul className="workspace-status-list">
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
                  <strong>{models.latestFault ? pretty(models.latestFault) : "None"}</strong> ·{" "}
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

        <div className="grid grid--2">
          <Card
            title="Knowledge base and retrieval"
            headerAction={<Link className="workspace-text-link" to="/knowledge">Knowledge explorer</Link>}
          >
            {workspace.documents.isPending ? (
              <LoadingIndicator label="Reading document index" />
            ) : documents.length ? (
              <div className="stack">
                <div className="workspace-summary-tiles">
                  <div className="workspace-summary-tile"><strong>{documents.length}</strong><span>Documents</span></div>
                  <div className="workspace-summary-tile"><strong>{ingestion.READY}</strong><span>Indexed</span></div>
                  <div className="workspace-summary-tile"><strong>{ingestion.PENDING + ingestion.PROCESSING}</strong><span>In progress</span></div>
                  <div className="workspace-summary-tile"><strong>{ingestion.FAILED}</strong><span>Failed</span></div>
                </div>
                {ingestion.FAILED ? (
                  <div className="workspace-callout">
                    <strong>
                      <TriangleAlert size={14} aria-hidden="true" /> {ingestion.FAILED} document
                      {ingestion.FAILED === 1 ? "" : "s"} failed ingestion
                    </strong>
                    <p>Failed documents are excluded from retrieval evidence until re-uploaded.</p>
                  </div>
                ) : null}
                <ul className="workspace-record-list">
                  {documents.slice(0, 5).map((document) => (
                    <li key={document.id}>
                      <div>
                        <strong>{document.title}</strong>
                        <small>{pretty(document.documentType)} · v{document.version} · {formatDateTime(document.updatedAt ?? document.createdAt)}</small>
                      </div>
                      <Badge tone={document.ingestionStatus === "READY" ? "success" : document.ingestionStatus === "FAILED" ? "danger" : "warning"}>
                        {pretty(document.ingestionStatus)}
                      </Badge>
                    </li>
                  ))}
                </ul>
                <p className="workspace-muted">
                  Retrieval health is shown through ingestion state and the investigation pipeline. Qdrant collection
                  statistics are not exposed by the current API.
                </p>
              </div>
            ) : (
              <EmptyState title="No knowledge documents" description="Upload manuals so investigations can cite your own procedures." />
            )}
          </Card>

          <Card title="LLM provider" headerAction={<Cpu size={18} aria-hidden="true" />}>
            <div className="stack">
              <div className="workspace-callout">
                <strong>Deployment-managed configuration</strong>
                <p>
                  Provider credentials, model selection and token budgets are configured in the intelligence service
                  environment. The FERON API does not expose a secure organization-level provider configuration endpoint, so
                  editable values are deliberately not shown.
                </p>
              </div>
              <ul className="workspace-status-list">
                {readiness.data?.checks
                  .filter((check) => check.name === "intelligence")
                  .map((check) => (
                    <li key={check.name}>
                      <span className={`workspace-status-dot workspace-status-dot--${check.status}`} aria-hidden="true" />
                      <strong>Investigation pipeline</strong>
                      <span>{check.status === "up" ? `${check.latencyMs?.toFixed(0) ?? "—"} ms` : check.error ?? "Unavailable"}</span>
                    </li>
                  ))}
              </ul>
              <p className="workspace-muted">
                Token usage, provider errors and per-model latency are not recorded by the current API. The health center
                reports what the platform actually measures.
              </p>
            </div>
          </Card>
        </div>

        <Card title="Alert thresholds in force" headerAction={<AlertTriangle size={18} aria-hidden="true" />}>
          <div className="workspace-table-desktop">
            <table className="schema-table">
              <thead>
                <tr>
                  <th scope="col">Signal</th>
                  <th scope="col">Rule</th>
                  <th scope="col">Where it applies</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>Asset attention</td><td>Latest completed diagnostic is not <code>healthy</code></td><td>Command center, asset register, alerts</td></tr>
                <tr><td>Overdue work order</td><td>Still OPEN more than 7 days after the incident date</td><td>Work orders, command center alerts</td></tr>
                <tr><td>High priority work</td><td>Overdue, or the asset&rsquo;s latest diagnostic is flagged</td><td>Work order priority column</td></tr>
                <tr><td>Availability window</td><td>90 days of asset operating capacity minus recorded downtime</td><td>Plant performance</td></tr>
                <tr><td>Cache health</td><td>Live Redis cache counters and latency over the last 24 hours</td><td>System health center, cache analytics</td></tr>
              </tbody>
            </table>
          </div>
          <p className="workspace-muted">
            These thresholds are evaluated by the interface from live records. Editable, persisted threshold settings are not
            part of the current API, so they are documented rather than simulated as configurable.
          </p>
        </Card>

        <Card title="Audit and security events" headerAction={<Database size={18} aria-hidden="true" />}>
          {!workspace.canViewAudit ? (
            <EmptyState
              title="Audit visibility required"
              description="Only the ADMIN role may read the organization security audit trail."
            />
          ) : workspace.audit.isPending ? (
            <LoadingIndicator label="Loading audit events" />
          ) : logs.length ? (
            <>
              <div className="workspace-table-desktop">
                <table className="schema-table">
                  <thead>
                    <tr>
                      <th scope="col">Timestamp</th>
                      <th scope="col">Action</th>
                      <th scope="col">Actor</th>
                      <th scope="col">Outcome</th>
                      <th scope="col">IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.slice(0, 12).map((log) => (
                      <tr key={log.id}>
                        <td>{formatDateTime(log.createdAt)}</td>
                        <td><code>{log.action}</code></td>
                        <td>{memberName(log.userId)}</td>
                        <td>
                          <Badge tone={log.outcome === "success" ? "success" : log.outcome === "denied" ? "warning" : "danger"}>
                            {log.outcome}
                          </Badge>
                        </td>
                        <td><code>{log.ipAddress ?? "—"}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="workspace-mobile-list">
                {logs.slice(0, 12).map((log) => (
                  <article className="workspace-mobile-card" key={log.id}>
                    <div className="workspace-card-heading">
                      <strong>{pretty(log.action)}</strong>
                      <Badge tone={log.outcome === "success" ? "success" : log.outcome === "denied" ? "warning" : "danger"}>
                        {log.outcome}
                      </Badge>
                    </div>
                    <span className="workspace-muted">{memberName(log.userId)} · {formatDateTime(log.createdAt)}</span>
                  </article>
                ))}
              </div>
              <p className="workspace-muted">
                The audit trail holds the most recent 100 security events for the organization, including sign-ins, role
                changes and work-order transitions.
              </p>
            </>
          ) : (
            <EmptyState title="No audit events" description="Security and administration events will appear here." />
          )}
        </Card>

        <div className="stack">
          <p className="workspace-footnote">
            <BookOpen size={14} aria-hidden="true" />
            The system health center reports live dependency probes, cache counters, document ingestion state and model
            versions recorded on inference results. It does not estimate the values it cannot measure.
          </p>
        </div>
      </div>
    </ResponsiveContainer>
  );
}
