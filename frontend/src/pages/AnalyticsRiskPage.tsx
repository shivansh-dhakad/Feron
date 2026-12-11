import { useMemo, useState } from "react";
import { AlertTriangle, Info, ShieldAlert } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer as ChartContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { AnalyticsFilterBar } from "../components/analytics/AnalyticsFilterBar";
import { MachineDrawer } from "../components/analytics/MachineDrawer";
import { useReliabilityData } from "../lib/useReliabilityData";

function label(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  return value.replaceAll("_", " ");
}

function number(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return value.toFixed(digits);
}

function chartTooltip() {
  return {
    contentStyle: { background: "var(--color-surface)", border: "1px solid var(--color-border-strong)", borderRadius: 8 },
    labelStyle: { color: "var(--color-text-muted)" },
  };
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

export function AnalyticsRiskPage() {
  const { filters, query, data } = useReliabilityData();
  const [drawerMachine, setDrawerMachine] = useState<string | null>(null);
  const machines = data?.filters.options.machines ?? [];
  const lines = data?.filters.options.lines ?? [];
  const faultClasses = data?.filters.options.faultClasses ?? [];

  const counts = useMemo(() => {
    const items = data?.risk.items ?? [];
    return {
      high: items.filter((item) => item.riskScore >= 75).length,
      medium: items.filter((item) => item.riskScore >= 40 && item.riskScore < 75).length,
      low: items.filter((item) => item.riskScore < 40).length,
    };
  }, [data]);

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Predictive risk" title="Risk prioritisation" description="Machine risk ranking, early warnings and signal findings." />
      <AnalyticsFilterBar machines={machines} lines={lines} faultClasses={faultClasses} />
      {query.isPending ? (
        <LoadingIndicator label="Loading risk analytics" />
      ) : query.isError ? (
        <Card><ErrorState title="Risk analytics unavailable" description="Organization records could not be loaded." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card>
      ) : !data ? (
        <Card><EmptyState title="No risk data" description="Select a period with machines or predictions." /></Card>
      ) : (
        <div className="stack">
          <section className="rel-metrics rel-metrics--four" aria-label="Risk summary">
            <Metric label="Machines ranked" value={String(data.risk.items.length)} note="Ranked by the current risk score" />
            <Metric label="High risk" value={String(counts.high)} note="Score 75 or more" warning={counts.high > 0} />
            <Metric label="Medium risk" value={String(counts.medium)} note="Score 40 to 74" />
            <Metric label="Early warnings" value={String(data.risk.earlyWarnings.length)} note="Machines above the alert level" warning={data.risk.earlyWarnings.length > 0} />
          </section>

          <div className="rel-note">
            <ShieldAlert size={18} aria-hidden="true" />
            <div>
              <strong>How the risk score works</strong>
              <p>{data.risk.method}</p>
            </div>
          </div>

          {data.risk.earlyWarnings.length ? (
            <Card title="Early warnings">
              <ul className="rel-rows">
                {data.risk.earlyWarnings.map((item) => (
                  <li className="rel-row" key={item.machineId}>
                    <div className="rel-row__text">
                      <span className="rel-row__title">{item.name}</span>
                      <span className="rel-row__meta">{item.message}</span>
                    </div>
                    <Badge tone={item.riskScore >= 75 ? "danger" : "warning"}>Score {item.riskScore}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card title="Risk prioritisation" headerAction={<span className="rel-row__value">{data.risk.items.length} machines</span>}>
            {data.risk.items.length ? (
              <>
                <div className="workspace-table-desktop">
                  <table className="rel-table">
                    <thead><tr><th>Machine</th><th>Line</th><th>Score</th><th>Latest prediction</th><th>Flags (90 d)</th><th>Criticality</th><th>Basis</th></tr></thead>
                    <tbody>
                      {data.risk.items.map((item) => (
                        <tr key={item.machineId} onClick={() => setDrawerMachine(item.machineId)} style={{ cursor: "pointer" }}>
                          <td>{item.name}</td>
                          <td>{item.line}</td>
                          <td><Badge tone={item.riskScore >= 75 ? "danger" : item.riskScore >= 40 ? "warning" : "neutral"}>{item.riskScore}</Badge></td>
                          <td>{label(item.latestFault)}{item.latestConfidence != null ? ` · ${item.latestConfidence.toFixed(2)}` : ""}</td>
                          <td>{item.flaggedRecent} / {item.recentDiagnostics}</td>
                          <td>{item.criticality}/5</td>
                          <td>{item.basis}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="workspace-mobile-list">
                  {data.risk.items.map((item) => (
                    <div key={item.machineId} className="workspace-mobile-card" onClick={() => setDrawerMachine(item.machineId)} style={{ cursor: "pointer" }}>
                      <div className="row"><strong>{item.name}</strong><Badge tone={item.riskScore >= 75 ? "danger" : item.riskScore >= 40 ? "warning" : "neutral"}>{item.riskScore}</Badge></div>
                      <span>{item.line} · criticality {item.criticality}/5</span>
                      <span>{label(item.latestFault)} · {item.flaggedRecent} of {item.recentDiagnostics} recent flags</span>
                      <small>{item.basis}</small>
                    </div>
                  ))}
                </div>
              </>
            ) : <EmptyState title="No machines to rank" description="Risk ranking needs completed diagnostics or maintenance records." />}
          </Card>

          <div className="rel-split">
            <Card title="Weekly flagged predictions">
              {data.risk.weekly.some((week) => week.total > 0) ? (
                <div className="workspace-chart">
                  <ChartContainer width="100%" height="100%">
                    <LineChart data={data.risk.weekly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid stroke="var(--color-border)" vertical={false} />
                      <XAxis dataKey="weekStart" tick={{ fill: "var(--color-text-muted)", fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                      <Tooltip {...chartTooltip()} />
                      <Line type="monotone" dataKey="flagged" name="Flagged" stroke="var(--chart-2)" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="total" name="Completed" stroke="var(--chart-1)" strokeWidth={1.5} dot={false} />
                    </LineChart>
                  </ChartContainer>
                </div>
              ) : <EmptyState title="No weekly signal" description="Twelve weeks of prediction history build this chart." />}
            </Card>

            <Card title="Signal change findings">
              <div className="stack">
                {data.risk.anomaly ? (
                  <div className="rel-note rel-note--warning">
                    <AlertTriangle size={18} aria-hidden="true" />
                    <div><strong>Possible anomaly</strong><p>Week of {data.risk.anomaly.weekStart} has {data.risk.anomaly.flagged} flagged predictions against a weekly average of {number(data.risk.anomaly.average)}.</p></div>
                  </div>
                ) : <p className="workspace-muted">No weekly count falls above the two-standard-deviation alert level.</p>}
                {data.risk.changePoint ? (
                  <div className="rel-note">
                    <Info size={18} aria-hidden="true" />
                    <div><strong>Change point</strong><p>Mean weekly flags moved from {number(data.risk.changePoint.before)} to {number(data.risk.changePoint.after)} at week {data.risk.changePoint.index + 1}. This is a statistical split of model flags, not proof of a cause.</p></div>
                  </div>
                ) : <p className="workspace-muted">No change point passes the minimum spread test. More history is needed.</p>}
                <p className="workspace-muted">Anomaly and change-point results describe flag counts only. They are not vibration or sensor measurements.</p>
              </div>
            </Card>
          </div>
        </div>
      )}
      <MachineDrawer open={Boolean(drawerMachine)} machineId={drawerMachine} onClose={() => setDrawerMachine(null)} riskItem={data?.risk.items.find((item) => item.machineId === drawerMachine)} />
    </ResponsiveContainer>
  );
}
