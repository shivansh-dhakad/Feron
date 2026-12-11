import { useMemo } from "react";
import { Download } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { AnalyticsFilterBar } from "../components/analytics/AnalyticsFilterBar";
import { useReliabilityData } from "../lib/useReliabilityData";
import { downloadCsv } from "../pages/ReliabilityAnalyticsPage";

const BAR_TONES: Record<string, string> = {
  healthy: "success",
  bearing_fault: "warning",
  imbalance: "accent",
  looseness: "danger",
  misalignment: "info",
};

function label(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  return value.replaceAll("_", " ");
}

function fixed(value: number | null | undefined, digits = 1, suffix = ""): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}${suffix}`;
}

function Metric({ label: heading, value, note, warning }: { label: string; value: string; note: string; warning?: boolean }) {
  return (
    <article className={`rel-metric${warning ? " rel-metric--warning" : ""}`}>
      <span className="rel-metric__label">{heading}</span>
      <p className="rel-metric__value">{value}</p>
      <span className="rel-metric__note">{note}</span>
    </article>
  );
}

export function AnalyticsOverviewPage() {
  const { filters, query, data } = useReliabilityData();

  const exportRows = useMemo(() => data?.overview.faultDistribution.map((item) => ({ fault_class: item.faultClass, predictions: item.count })) ?? [], [data]);
  const machines = data?.filters.options.machines ?? [];
  const lines = data?.filters.options.lines ?? [];
  const faultClasses = data?.filters.options.faultClasses ?? [];

  const distribution = useMemo(() => (data?.overview.faultDistribution ?? []).filter((item) => item.count > 0 || item.faultClass !== "healthy"), [data]);
  const maxCount = Math.max(...distribution.map((item) => item.count), 1);
  const completed = data?.overview.diagnostics.completed ?? 0;
  const attention = useMemo(
    () => [...(data?.risk.items ?? [])].filter((item) => item.riskScore > 0).sort((a, b) => b.riskScore - a.riskScore).slice(0, 5),
    [data],
  );

  return (
    <ResponsiveContainer size="wide">
      <PageHeader
        eyebrow="Reliability intelligence"
        title="Analytics overview"
        description="Failure patterns, risk priorities and model quality for rotating equipment, using live organization records."
        actions={
          <Button variant="secondary" leadingIcon={<Download size={16} aria-hidden="true" />} disabled={exportRows.length === 0} onClick={() => downloadCsv(`feron-analytics-overview-${filters.from}-to-${filters.to}`, exportRows)}>Export CSV</Button>
        }
      />
      <AnalyticsFilterBar machines={machines} lines={lines} faultClasses={faultClasses} />
      {query.isPending ? (
        <LoadingIndicator label="Loading reliability analytics" />
      ) : query.isError ? (
        <Card><ErrorState title="Reliability analytics unavailable" description="Organization records could not be loaded. No placeholder values are shown." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card>
      ) : !data ? (
        <Card><EmptyState title="No analytics data" description="Select a period with machines, predictions or maintenance cases." /></Card>
      ) : (
        <div className="stack">
          <section className="rel-metrics" aria-label="Period summary">
            <Metric label="Predicted faults" value={String(data.overview.diagnostics.flagged)} note={`${fixed(data.overview.diagnostics.flaggedRate)}% of ${completed} predictions`} warning={data.overview.diagnostics.flagged > 0} />
            <Metric label="Flagged machines" value={String(data.overview.machines.withFlag)} note={`of ${data.overview.machines.assessed} assessed`} />
            <Metric label="Maintenance cases" value={String(data.overview.cases.total)} note={`${data.overview.cases.open} open · ${data.overview.cases.resolved} closed`} />
            <Metric label="MTTR" value={data.overview.cases.mttrHours == null ? "—" : fixed(data.overview.cases.mttrHours, 1, " h")} note="Recorded cases only" />
            <Metric label="Healthy scored" value={String(data.overview.diagnostics.healthy)} note="Completed predictions scored healthy" />
            <Metric label="Machines in scope" value={String(data.overview.machines.inScope)} note={`of ${data.overview.machines.total} in the organization`} />
          </section>

          <div className="rel-split rel-split--wide">
            <Card
              title="Fault distribution (model predictions)"
              headerAction={<Button size="sm" variant="ghost" leadingIcon={<Download size={14} aria-hidden="true" />} onClick={() => downloadCsv(`feron-analytics-overview-${filters.from}-to-${filters.to}`, exportRows)}>CSV</Button>}
            >
              {distribution.length ? (
                <div className="stack">
                  <div className="rel-bars">
                    {distribution.map((item) => (
                      <div className="rel-bar" key={item.faultClass}>
                        <div className="rel-bar__head">
                          <span>{label(item.faultClass)}</span>
                          <span className="rel-bar__value">{item.count} ({completed ? fixed((item.count / completed) * 100) : "0.0"}%)</span>
                        </div>
                        <div className="rel-bar__track">
                          <div className={`rel-bar__fill rel-bar__fill--${BAR_TONES[item.faultClass] ?? "accent"}`} style={{ width: `${Math.max((item.count / maxCount) * 100, 2)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="workspace-muted">Counts come from completed classifier runs. They are not confirmed failures.</p>
                </div>
              ) : <EmptyState title="No completed predictions" description="Run a diagnostic on a machine to start the fault distribution." />}
            </Card>

            <Card title="Needs attention" headerAction={<span className="rel-row__value">Top risk scores</span>}>
              {attention.length ? (
                <ul className="rel-rows">
                  {attention.map((item) => (
                    <li className="rel-row" key={item.machineId}>
                      <div className="rel-row__text">
                        <span className="rel-row__title">{item.name}</span>
                        <span className="rel-row__meta">{label(item.latestFault)} · {item.line}</span>
                      </div>
                      <Badge tone={item.riskScore >= 75 ? "danger" : "warning"}>Score {item.riskScore}</Badge>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No early warnings" description="Machines above the risk threshold appear here." />}
            </Card>
          </div>

          <Card title="Recurring machine failures">
              {data.patterns.recurring.length ? (
                <ul className="rel-rows">
                  {data.patterns.recurring.slice(0, 6).map((item) => (
                    <li className="rel-row" key={item.machineId}>
                      <div className="rel-row__text">
                        <span className="rel-row__title">{item.name}</span>
                        <span className="rel-row__meta">{item.line} · {item.classes.map(label).join(", ") || "No predicted class"}</span>
                      </div>
                      <span className="rel-row__value">{item.flagged} flags · {item.cases} cases</span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No repeated failures" description="Machines with two or more flags or cases in the period appear here." />}
          </Card>

          <Card title="Fault concentration by line">
            {data.patterns.byLine.length ? (
              <>
                <div className="workspace-table-desktop">
                  <table className="rel-table">
                    <thead><tr><th>Line / location</th><th>Machines</th><th>Machines with a flag</th><th>Flagged predictions</th><th>Cases</th></tr></thead>
                    <tbody>
                      {data.patterns.byLine.map((item) => (
                        <tr key={item.line}><td>{item.line}</td><td>{item.machines}</td><td>{item.machinesWithFlag}</td><td>{item.flagged}</td><td>{item.cases}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="workspace-mobile-list">
                  {data.patterns.byLine.map((item) => (
                    <div key={item.line} className="workspace-mobile-card">
                      <strong>{item.line}</strong>
                      <span>{item.machines} machines · {item.machinesWithFlag} with a flag</span>
                      <span>{item.flagged} flagged predictions · {item.cases} cases</span>
                    </div>
                  ))}
                </div>
              </>
            ) : <EmptyState title="No line data" description="Machines need a location before faults can be grouped by line." />}
          </Card>
        </div>
      )}
    </ResponsiveContainer>
  );
}
