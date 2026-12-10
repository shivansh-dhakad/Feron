import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Download, Info, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer as ChartContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingIndicator, PageHeader, ResponsiveContainer, Select } from "../components/ui";
import { getData } from "../lib/workspace";

const FAULT_CLASSES = ["healthy", "bearing_fault", "imbalance", "looseness", "misalignment"] as const;
const FAULT_COLORS: Record<string, string> = {
  healthy: "var(--color-success)",
  bearing_fault: "var(--chart-2)",
  imbalance: "var(--chart-4)",
  looseness: "var(--chart-1)",
  misalignment: "var(--chart-5)",
  unknown: "var(--color-border-strong)",
};

const ClassCount = z.object({ faultClass: z.string(), count: z.number() });
const Unavailable = z.object({ metric: z.string(), reason: z.string() });
const MonthlyRow = z.object({
  month: z.string(),
  total: z.number(),
  flagged: z.number(),
  healthy: z.number(),
  bearing_fault: z.number(),
  imbalance: z.number(),
  looseness: z.number(),
  misalignment: z.number(),
}).passthrough();

export const ReliabilitySchema = z.object({
  generatedAt: z.string(),
  period: z.object({ from: z.string(), to: z.string(), days: z.number() }),
  filters: z.object({
    options: z.object({
      lines: z.array(z.string()),
      machines: z.array(z.object({ id: z.string(), name: z.string(), line: z.string() })),
      faultClasses: z.array(z.string()),
    }),
  }).passthrough(),
  overview: z.object({
    machines: z.object({ total: z.number(), inScope: z.number(), assessed: z.number(), withFlag: z.number(), withCase: z.number() }),
    diagnostics: z.object({
      total: z.number(), completed: z.number(), flagged: z.number(), healthy: z.number(),
      flaggedRate: z.number(), machinesWithFlagRate: z.number(),
    }),
    cases: z.object({
      total: z.number(), open: z.number(), resolved: z.number(),
      mttrHours: z.number().nullable(), medianResolutionHours: z.number().nullable(),
    }),
    faultDistribution: z.array(ClassCount),
    unavailable: z.array(Unavailable),
  }),
  patterns: z.object({
    monthly: z.array(MonthlyRow),
    byMachine: z.array(z.object({
      machineId: z.string(), name: z.string(), line: z.string(), criticality: z.number(),
      total: z.number(), flagged: z.number(), healthy: z.number(), cases: z.number(),
      latestFault: z.string().nullable(), latestFlaggedAt: z.string().nullable(),
    })),
    byModel: z.array(z.object({
      manufacturer: z.string(), model: z.string(), machines: z.number(), flagged: z.number(), healthy: z.number(), cases: z.number(),
    })),
    byLine: z.array(z.object({ line: z.string(), machines: z.number(), flagged: z.number(), cases: z.number(), machinesWithFlag: z.number() })),
    recurring: z.array(z.object({
      machineId: z.string(), name: z.string(), line: z.string(), flagged: z.number(), cases: z.number(),
      classes: z.array(z.string()), lastOccurredAt: z.string().nullable(),
    })),
    correlations: z.object({ available: z.boolean(), reason: z.string() }),
  }),
  risk: z.object({
    method: z.string(),
    items: z.array(z.object({
      machineId: z.string(), name: z.string(), line: z.string(), criticality: z.number(),
      riskScore: z.number(), assessed: z.boolean(), latestFault: z.string().nullable(),
      latestConfidence: z.number().nullable(), latestFlaggedAt: z.string().nullable(),
      flaggedTotal: z.number(), flaggedRecent: z.number(), recentDiagnostics: z.number(),
      openCase: z.boolean(), basis: z.string(),
    })),
    earlyWarnings: z.array(z.object({ machineId: z.string(), name: z.string(), message: z.string(), riskScore: z.number() })),
    weekly: z.array(z.object({ weekStart: z.string(), flagged: z.number(), total: z.number() })),
    anomaly: z.object({ weekStart: z.string(), flagged: z.number(), average: z.number() }).nullable(),
    changePoint: z.object({ index: z.number(), before: z.number(), after: z.number() }).nullable(),
  }),
  model: z.object({
    metricsAvailable: z.boolean(),
    reason: z.string(),
    driftAvailable: z.boolean(),
    falseHealthy: z.object({
      available: z.boolean(), windowDays: z.number(), healthyPredictions: z.number(),
      possibleFalseHealthy: z.number(), rate: z.number(), caveat: z.string(),
    }),
    confidence: z.object({
      available: z.boolean(), average: z.number().nullable(),
      buckets: z.array(z.object({ bucket: z.string(), count: z.number() })),
    }),
    versions: z.array(z.object({ version: z.string(), count: z.number() })),
    dataset: z.object({ records: z.number(), firstAt: z.string().nullable(), lastAt: z.string().nullable() }).nullable(),
  }),
  features: z.object({
    available: z.boolean(), reason: z.string(), columns: z.array(z.string()), unavailable: z.array(z.string()),
  }),
  maintenance: z.object({
    mttrHours: z.number().nullable(), medianResolutionHours: z.number().nullable(),
    closedCases: z.number(), repeatFailures: z.number(), recurrenceWindowDays: z.number(),
    monthly: z.array(z.object({ month: z.string(), cases: z.number(), resolved: z.number() })),
    byLine: z.array(z.object({
      line: z.string(), cases: z.number(), resolved: z.number(), mttrHours: z.number().nullable(), repeatCases: z.number(),
    })),
    unavailable: z.array(Unavailable),
  }),
  previousPeriod: z.object({
    machines: z.object({ total: z.number(), inScope: z.number(), assessed: z.number(), withFlag: z.number(), withCase: z.number() }),
    diagnostics: z.object({ total: z.number(), completed: z.number(), flagged: z.number(), healthy: z.number(), flaggedRate: z.number(), machinesWithFlagRate: z.number() }),
    cases: z.object({ total: z.number(), open: z.number(), resolved: z.number(), mttrHours: z.number().nullable(), medianResolutionHours: z.number().nullable() }),
  }).optional(),
  failureIntelligence: z.object({
    records: z.array(z.object({
      caseId: z.string(), machineId: z.string(), machineName: z.string(),
      manufacturer: z.string().nullable(), model: z.string().nullable(), line: z.string(),
      occurredAt: z.string(), status: z.string(), title: z.string(), resolution: z.string().nullable(),
      predictedClass: z.string().nullable(), predictionConfidence: z.number().nullable(), predictionLink: z.string(),
    })),
    byModel: z.array(z.object({ model: z.string(), cases: z.number(), classes: z.array(ClassCount) })),
    caveat: z.string(),
  }),
}).passthrough();

export type Data = z.infer<typeof ReliabilitySchema>;
type Tab = "overview" | "patterns" | "risk" | "model" | "features" | "maintenance" | "failure";

const TABS: { key: Tab; label: string }[] = [
  { key: "overview", label: "Reliability overview" },
  { key: "patterns", label: "Fault patterns" },
  { key: "risk", label: "Predictive risk" },
  { key: "model", label: "Model quality" },
  { key: "features", label: "Feature & signal" },
  { key: "maintenance", label: "Maintenance effect" },
  { key: "failure", label: "Failure intelligence" },
];

/* One path per tab, so the sidebar highlight always follows the shown tab. */
const TAB_PATHS: Record<Tab, string> = {
  overview: "/analytics/reliability",
  patterns: "/analytics/faults",
  risk: "/analytics/risk",
  model: "/analytics/model",
  features: "/analytics/signals",
  maintenance: "/analytics/maintenance",
  failure: "/analytics/failure",
};

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

function label(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  return value.replaceAll("_", " ");
}

function number(value: number | null | undefined, digits = 1, suffix = ""): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}${suffix}`;
}

export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]!);
  const escape = (value: unknown) => `"${String(value ?? "").replaceAll("\"", "\"\"")}"`;
  const csv = [headers.join(","), ...rows.map((row) => headers.map((header) => escape(row[header])).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function Kpi({ label: heading, value, note, warning, delta }: { label: string; value: string; note: string; warning?: boolean; delta?: string }) {
  return (
    <div className={`admin-kpi${warning ? " is-warning" : ""}`}>
      <span className="admin-kpi__label">{heading}</span>
      <strong className="admin-kpi__value">{value}</strong>
      <span className="admin-kpi__note">{note}</span>
      {delta ? <span className="admin-kpi__delta">{delta}</span> : null}
    </div>
  );
}

function previousDelta(current: number | null | undefined, previous: number | null | undefined, suffix = ""): string | undefined {
  if (current == null || previous == null || !Number.isFinite(current) || !Number.isFinite(previous)) return undefined;
  const diff = current - previous;
  const sign = diff > 0 ? "+" : "";
  return `${sign}${diff.toFixed(1)}${suffix} vs previous period`;
}

function UnavailableList({ items }: { items: { metric: string; reason: string }[] }) {
  return (
    <ul className="rel-unavailable">
      {items.map((item) => (
        <li key={item.metric}>
          <strong>{item.metric}</strong>
          <span>{item.reason}</span>
        </li>
      ))}
    </ul>
  );
}

function NotMeasured({ title, reason }: { title: string; reason: string }) {
  return (
    <div className="rel-note rel-note--warning" role="status">
      <AlertTriangle size={18} aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        <p>{reason}</p>
      </div>
    </div>
  );
}

function chartTooltip() {
  return {
    contentStyle: { background: "var(--color-surface)", border: "1px solid var(--color-border-strong)", borderRadius: 8 },
    labelStyle: { color: "var(--color-text-muted)" },
  };
}

export function MonthlyChart({ rows }: { rows: z.infer<typeof MonthlyRow>[] }) {
  return (
    <div className="workspace-chart workspace-chart--tall">
      <ChartContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--color-border)" vertical={false} />
          <XAxis dataKey="month" tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
          <YAxis allowDecimals={false} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
          <Tooltip {...chartTooltip()} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {FAULT_CLASSES.map((faultClass) => (
            <Bar key={faultClass} dataKey={faultClass} name={label(faultClass)} stackId="faults" fill={FAULT_COLORS[faultClass]} />
          ))}
        </BarChart>
      </ChartContainer>
    </div>
  );
}

export function OverviewPanel({ data, onExport }: { data: Data; onExport: () => void }) {
  const { overview } = data;
  const previous = data.previousPeriod;
  const distribution = overview.faultDistribution.filter((item) => item.count > 0 || item.faultClass !== "healthy");
  return (
    <div className="stack">
      <div className="admin-kpis">
        <Kpi label="Predicted faults" value={String(overview.diagnostics.flagged)} note={`${number(overview.diagnostics.flaggedRate)}% of ${overview.diagnostics.completed} completed predictions`} warning={overview.diagnostics.flagged > 0} delta={previous ? previousDelta(overview.diagnostics.flagged, previous.diagnostics.flagged) : undefined} />
        <Kpi label="Machines with a flag" value={String(overview.machines.withFlag)} note={`of ${overview.machines.assessed} assessed machines`} delta={previous ? previousDelta(overview.machines.withFlag, previous.machines.withFlag) : undefined} />
        <Kpi label="Maintenance cases" value={String(overview.cases.total)} note={`${overview.cases.open} open · ${overview.cases.resolved} closed`} delta={previous ? previousDelta(overview.cases.total, previous.cases.total) : undefined} />
        <Kpi label="MTTR" value={overview.cases.mttrHours == null ? "—" : number(overview.cases.mttrHours, 1, " h")} note="Mean time from incident to resolution, recorded cases only" delta={previous ? previousDelta(overview.cases.mttrHours, previous.cases.mttrHours, " h") : undefined} />
        <Kpi label="Health predictions" value={String(overview.diagnostics.healthy)} note="Completed predictions scored healthy" delta={previous ? previousDelta(overview.diagnostics.healthy, previous.diagnostics.healthy) : undefined} />
        <Kpi label="Machines in scope" value={String(overview.machines.inScope)} note={`of ${overview.machines.total} in the organization`} delta={previous ? previousDelta(overview.machines.inScope, previous.machines.inScope) : undefined} />
      </div>

      <div className="grid grid--2">
        <Card title="Fault distribution" headerAction={<Button size="sm" variant="ghost" leadingIcon={<Download size={14} aria-hidden="true" />} onClick={onExport}>CSV</Button>}>
          {distribution.length ? (
            <div className="stack">
              <div className="workspace-chart">
                <ChartContainer width="100%" height="100%">
                  <BarChart data={distribution} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
                    <CartesianGrid stroke="var(--color-border)" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                    <YAxis type="category" dataKey="faultClass" width={112} tickFormatter={label} tick={{ fill: "var(--color-text-muted)", fontSize: 12 }} />
                    <Tooltip {...chartTooltip()} />
                    <Bar dataKey="count" name="Predictions" radius={[0, 4, 4, 0]}>
                      {distribution.map((item) => <Cell key={item.faultClass} fill={FAULT_COLORS[item.faultClass] ?? "var(--chart-3)"} />)}
                    </Bar>
                  </BarChart>
                </ChartContainer>
              </div>
              <p className="workspace-muted">Counts come from completed model predictions. They are not confirmed failures.</p>
            </div>
          ) : <EmptyState title="No completed predictions" description="Run a diagnostic on a machine to start the fault distribution." />}
        </Card>

        <Card title="Metrics this data cannot support">
          <UnavailableList items={overview.unavailable} />
          <p className="workspace-muted">These metrics stay blank on purpose. FERON does not substitute sample figures.</p>
        </Card>
      </div>
    </div>
  );
}

export function PatternsPanel({ data, onExport }: { data: Data; onExport: () => void }) {
  const { patterns } = data;
  const topMachines = patterns.byMachine.slice(0, 10).map((item) => ({ ...item, short: item.name.length > 26 ? `${item.name.slice(0, 26)}…` : item.name }));
  return (
    <div className="stack">
      <div className="grid grid--2">
        <Card title="Fault frequency over time">
          {patterns.monthly.length ? <MonthlyChart rows={patterns.monthly} /> : <EmptyState title="No monthly history" description="Predictions in the selected period will build this trend." />}
        </Card>
        <Card title="Fault distribution across machines">
          {topMachines.length ? (
            <div className="workspace-chart workspace-chart--tall">
              <ChartContainer width="100%" height="100%">
                <BarChart data={topMachines} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
                  <CartesianGrid stroke="var(--color-border)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                  <YAxis type="category" dataKey="short" width={150} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                  <Tooltip {...chartTooltip()} />
                  <Bar dataKey="flagged" name="Flagged predictions" fill="var(--chart-2)" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="cases" name="Maintenance cases" fill="var(--chart-3)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ChartContainer>
            </div>
          ) : <EmptyState title="No machine patterns" description="Flagged predictions and maintenance cases group by machine here." />}
        </Card>
      </div>

      <Card title="Fault concentration by line" headerAction={<Button size="sm" variant="ghost" leadingIcon={<Download size={14} aria-hidden="true" />} onClick={onExport}>CSV</Button>}>
        {patterns.byLine.length ? (
          <div className="workspace-table-desktop">
            <table className="rel-table">
              <thead><tr><th>Line / location</th><th>Machines</th><th>Machines with a flag</th><th>Flagged predictions</th><th>Cases</th></tr></thead>
              <tbody>
                {patterns.byLine.map((item) => (
                  <tr key={item.line}><td>{item.line}</td><td>{item.machines}</td><td>{item.machinesWithFlag}</td><td>{item.flagged}</td><td>{item.cases}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title="No line data" description="Machines need a location before faults can be grouped by line." />}
        {patterns.byLine.length ? (
          <div className="workspace-mobile-list">
            {patterns.byLine.map((item) => (
              <div key={item.line} className="workspace-mobile-card">
                <strong>{item.line}</strong>
                <span>{item.machines} machines · {item.machinesWithFlag} with a flag</span>
                <span>{item.flagged} flagged predictions · {item.cases} cases</span>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <div className="grid grid--2">
        <Card title="Failure frequency by manufacturer and model">
          {patterns.byModel.length ? (
            <div className="workspace-table-desktop">
              <table className="rel-table">
                <thead><tr><th>Manufacturer</th><th>Model</th><th>Machines</th><th>Flagged</th><th>Cases</th></tr></thead>
                <tbody>
                  {patterns.byModel.map((item) => (
                    <tr key={`${item.manufacturer}-${item.model}`}><td>{item.manufacturer}</td><td>{item.model}</td><td>{item.machines}</td><td>{item.flagged}</td><td>{item.cases}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="No model data" description="Record manufacturer and model on machines to compare them." />}
        </Card>

        <Card title="Recurring machine failures">
          {patterns.recurring.length ? (
            <ul className="workspace-record-list">
              {patterns.recurring.map((item) => (
                <li key={item.machineId}>
                  <div>
                    <strong>{item.name}</strong>
                    <small>{item.line} · {item.classes.map(label).join(", ") || "No predicted class"}</small>
                  </div>
                  <span>{item.flagged} flags · {item.cases} cases</span>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No repeated failures" description="Machines with two or more flags or cases in the period appear here." />}
        </Card>
      </div>

      <div className="rel-note">
        <Info size={18} aria-hidden="true" />
        <div>
          <strong>Seasonal and operating-condition correlations</strong>
          <p>{patterns.correlations.reason}</p>
        </div>
      </div>
    </div>
  );
}

export function RiskPanel({ data, onMachineClick }: { data: Data; onMachineClick?: (machineId: string) => void }) {
  const { risk } = data;
  return (
    <div className="stack">
      <div className="rel-note">
        <ShieldAlert size={18} aria-hidden="true" />
        <div>
          <strong>How the risk score works</strong>
          <p>{risk.method}</p>
        </div>
      </div>

      {risk.earlyWarnings.length ? (
        <Card title="Early warnings">
          <ul className="workspace-record-list">
            {risk.earlyWarnings.map((item) => (
              <li key={item.machineId}>
                <div><strong>{item.name}</strong><small>{item.message}</small></div>
                <Badge tone={item.riskScore >= 75 ? "danger" : "warning"}>Score {item.riskScore}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card title="Risk prioritisation">
        {risk.items.length ? (
          <>
            <div className="workspace-table-desktop">
              <table className="rel-table">
                <thead><tr><th>Machine</th><th>Line</th><th>Score</th><th>Latest prediction</th><th>Flags (90 d)</th><th>Criticality</th><th>Basis</th></tr></thead>
                <tbody>
                  {risk.items.map((item) => (
                    <tr key={item.machineId} onClick={() => onMachineClick?.(item.machineId)} style={onMachineClick ? { cursor: "pointer" } : undefined}>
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
              {risk.items.map((item) => (
                <div key={item.machineId} className="workspace-mobile-card" onClick={() => onMachineClick?.(item.machineId)} style={onMachineClick ? { cursor: "pointer" } : undefined}>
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

      <div className="grid grid--2">
        <Card title="Weekly flagged predictions">
          {risk.weekly.some((week) => week.total > 0) ? (
            <div className="workspace-chart">
              <ChartContainer width="100%" height="100%">
                <LineChart data={risk.weekly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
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
            {risk.anomaly ? (
              <div className="rel-note rel-note--warning">
                <AlertTriangle size={18} aria-hidden="true" />
                <div><strong>Possible anomaly</strong><p>Week of {risk.anomaly.weekStart} has {risk.anomaly.flagged} flagged predictions against a weekly average of {number(risk.anomaly.average)}.</p></div>
              </div>
            ) : <p className="workspace-muted">No weekly count falls above the two-standard-deviation alert level.</p>}
            {risk.changePoint ? (
              <div className="rel-note">
                <Info size={18} aria-hidden="true" />
                <div><strong>Change point</strong><p>Mean weekly flags moved from {number(risk.changePoint.before)} to {number(risk.changePoint.after)} at week {risk.changePoint.index + 1}. This is a statistical split of model flags, not proof of a cause.</p></div>
              </div>
            ) : <p className="workspace-muted">No change point passes the minimum spread test. More history is needed.</p>}
            <p className="workspace-muted">Anomaly and change-point results describe flag counts only. They are not vibration or sensor measurements.</p>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function ModelPanel({ data }: { data: Data }) {
  const { model } = data;
  const confidence = model.confidence;
  return (
    <div className="stack">
      <NotMeasured title="Classification metrics are not measured" reason={model.reason} />
      <div className="admin-kpis">
        <Kpi label="Possible false-healthy" value={String(model.falseHealthy.possibleFalseHealthy)} note={`of ${model.falseHealthy.healthyPredictions} healthy predictions`} warning={model.falseHealthy.possibleFalseHealthy > 0} />
        <Kpi label="Review rate" value={number(model.falseHealthy.rate, 1, "%")} note={`Healthy prediction followed by a case within ${model.falseHealthy.windowDays} days`} />
        <Kpi label="Average confidence" value={number(confidence.average, 2)} note="Score of the selected class, not a calibrated probability" />
        <Kpi label="Model versions" value={String(model.versions.length)} note={model.dataset ? `${model.dataset.records} records in this period` : "No prediction records"} />
      </div>

      <div className="grid grid--2">
        <Card title="False-healthy review signal">
          <p>A faulty motor classified as healthy is the most serious model error. True counts need confirmed labels.</p>
          <div className="rel-note rel-note--warning">
            <AlertTriangle size={18} aria-hidden="true" />
            <div><strong>What this figure is</strong><p>{model.falseHealthy.caveat}</p></div>
          </div>
          {model.falseHealthy.healthyPredictions === 0 ? <p className="workspace-muted">No healthy predictions exist in this period.</p> : null}
        </Card>

        <Card title="Prediction confidence distribution">
          {confidence.available ? (
            <div className="workspace-chart">
              <ChartContainer width="100%" height="100%">
                <BarChart data={confidence.buckets} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="bucket" tick={{ fill: "var(--color-text-muted)", fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                  <Tooltip {...chartTooltip()} />
                  <Bar dataKey="count" name="Predictions" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </div>
          ) : <EmptyState title="No confidence values" description="Completed predictions with a stored score appear here." />}
        </Card>
      </div>

      <div className="grid grid--2">
        <Card title="Model versions used">
          {model.versions.length ? <UnavailableList items={model.versions.map((item) => ({ metric: item.version, reason: `${item.count} completed prediction${item.count === 1 ? "" : "s"}` }))} /> : <p className="workspace-muted">No model version is recorded on predictions.</p>}
        </Card>
        <Card title="Evaluation dataset and drift">
          <div className="stack">
            <p className="workspace-muted">{model.dataset ? `Prediction records: ${model.dataset.records}. First: ${model.dataset.firstAt ? new Date(model.dataset.firstAt).toLocaleDateString() : "—"}. Last: ${model.dataset.lastAt ? new Date(model.dataset.lastAt).toLocaleDateString() : "—"}.` : "No evaluation period is stored."}</p>
            <NotMeasured title="Drift monitoring is not available" reason="Drift needs a reference dataset and labels. Neither is stored, so no drift score is shown." />
          </div>
        </Card>
      </div>
    </div>
  );
}

export function FeaturesPanel({ data }: { data: Data }) {
  const { features } = data;
  return (
    <div className="stack">
      <NotMeasured title="Signal-level analysis is not available" reason={features.reason} />
      <Card title="What is stored">
        {features.columns.length ? (
          <ul className="workspace-feature-tags">{features.columns.map((column) => <li key={column}>{column}</li>)}</ul>
        ) : <p className="workspace-muted">No feature column list is stored on the latest prediction.</p>}
      </Card>
      <Card title="Unavailable analyses">
        <UnavailableList items={features.unavailable.map((item) => ({ metric: item, reason: "Needs retained signal data or a feature-importance export from the model artifact." }))} />
      </Card>
    </div>
  );
}

export function MaintenancePanel({ data }: { data: Data }) {
  const { maintenance } = data;
  return (
    <div className="stack">
      <div className="admin-kpis">
        <Kpi label="MTTR" value={maintenance.mttrHours == null ? "—" : number(maintenance.mttrHours, 1, " h")} note="Recorded incident to resolution time" />
        <Kpi label="Median resolution" value={maintenance.medianResolutionHours == null ? "—" : number(maintenance.medianResolutionHours, 1, " h")} note="Less sensitive to one long repair" />
        <Kpi label="Resolved cases" value={String(maintenance.closedCases)} note="Resolved or closed in the period" />
        <Kpi label="Repeat failures" value={String(maintenance.repeatFailures)} note={`New case on the same machine within ${maintenance.recurrenceWindowDays} days`} warning={maintenance.repeatFailures > 0} />
      </div>

      <div className="grid grid--2">
        <Card title="Maintenance frequency">
          {maintenance.monthly.some((month) => month.cases > 0) ? (
            <div className="workspace-chart">
              <ChartContainer width="100%" height="100%">
                <BarChart data={maintenance.monthly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                  <Tooltip {...chartTooltip()} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="cases" name="Cases" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="resolved" name="Resolved" fill="var(--color-success)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </div>
          ) : <EmptyState title="No maintenance cases" description="Recorded cases build this chart." />}
        </Card>
        <Card title="Metrics this data cannot support">
          <UnavailableList items={maintenance.unavailable} />
        </Card>
      </div>

      <Card title="Maintenance by line">
        {maintenance.byLine.length ? (
          <div className="workspace-table-desktop">
            <table className="rel-table">
              <thead><tr><th>Line / location</th><th>Cases</th><th>Resolved</th><th>MTTR</th><th>Repeat cases</th></tr></thead>
              <tbody>
                {maintenance.byLine.map((item) => (
                  <tr key={item.line}><td>{item.line}</td><td>{item.cases}</td><td>{item.resolved}</td><td>{item.mttrHours == null ? "—" : number(item.mttrHours, 1, " h")}</td><td>{item.repeatCases}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title="No line-level maintenance" description="Cases linked to machines with a location appear here." />}
      </Card>
    </div>
  );
}

export function FailurePanel({ data, onExport }: { data: Data; onExport: () => void }) {
  const { failureIntelligence } = data;
  return (
    <div className="stack">
      <div className="rel-note rel-note--warning">
        <ShieldAlert size={18} aria-hidden="true" />
        <div><strong>Prediction is not confirmation</strong><p>{failureIntelligence.caveat}</p></div>
      </div>

      <Card title="Failure records by machine model">
        {failureIntelligence.byModel.length ? (
          <div className="workspace-table-desktop">
            <table className="rel-table">
              <thead><tr><th>Model</th><th>Cases</th><th>Predicted class mix</th></tr></thead>
              <tbody>
                {failureIntelligence.byModel.map((item) => (
                  <tr key={item.model}>
                    <td>{item.model}</td>
                    <td>{item.cases}</td>
                    <td>{item.classes.map((entry) => `${label(entry.faultClass)} (${entry.count})`).join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title="No failure records" description="Maintenance cases in the period appear here with their nearest prediction." />}
      </Card>

      <Card title="Combined failure record" headerAction={<Button size="sm" variant="ghost" leadingIcon={<Download size={14} aria-hidden="true" />} onClick={onExport}>CSV</Button>}>
        {failureIntelligence.records.length ? (
          <>
            <div className="workspace-table-desktop">
              <table className="rel-table">
                <thead><tr><th>Machine</th><th>Model</th><th>Date</th><th>Status</th><th>Predicted class</th><th>Link</th><th>Repair record</th></tr></thead>
                <tbody>
                  {failureIntelligence.records.map((record) => (
                    <tr key={record.caseId}>
                      <td>{record.machineName}</td>
                      <td>{record.model ?? "Not recorded"}</td>
                      <td>{new Date(record.occurredAt).toLocaleDateString()}</td>
                      <td><Badge tone={record.status === "OPEN" ? "warning" : "success"}>{record.status}</Badge></td>
                      <td>{label(record.predictedClass)}{record.predictionConfidence != null ? ` · ${record.predictionConfidence.toFixed(2)}` : ""}</td>
                      <td>{record.predictionLink}</td>
                      <td>{record.resolution ?? record.title}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="workspace-mobile-list">
              {failureIntelligence.records.map((record) => (
                <div key={record.caseId} className="workspace-mobile-card">
                  <div className="row"><strong>{record.machineName}</strong><Badge tone={record.status === "OPEN" ? "warning" : "success"}>{record.status}</Badge></div>
                  <span>{record.model ?? "Model not recorded"} · {new Date(record.occurredAt).toLocaleDateString()}</span>
                  <span>{label(record.predictedClass)} · {record.predictionLink}</span>
                  <small>{record.resolution ?? record.title}</small>
                </div>
              ))}
            </div>
          </>
        ) : <EmptyState title="No combined records" description="Record a maintenance case to combine prediction, repair notes and timing." />}
      </Card>
    </div>
  );
}

export function ReliabilityAnalyticsPage({ initialTab = "overview" }: { initialTab?: Tab }) {
  const { activeOrganization } = useAuth();
  const orgId = activeOrganization?.organizationId;
  const navigate = useNavigate();
  const tab = initialTab;
  const setTab = (next: Tab) => navigate(TAB_PATHS[next], { replace: true });
  const [from, setFrom] = useState(daysAgo(180));
  const [to, setTo] = useState(today());
  const [machineId, setMachineId] = useState("");
  const [line, setLine] = useState("");
  const [criticality, setCriticality] = useState("");
  const [faultClass, setFaultClass] = useState("");

  const params = useMemo(() => {
    const query = new URLSearchParams();
    if (from) query.set("from", `${from}T00:00:00.000Z`);
    if (to) query.set("to", `${to}T23:59:59.999Z`);
    if (machineId) query.set("machineId", machineId);
    if (line) query.set("line", line);
    if (criticality) query.set("criticality", criticality);
    if (faultClass) query.set("faultClass", faultClass);
    return query.toString();
  }, [from, to, machineId, line, criticality, faultClass]);

  const query = useQuery({
    queryKey: ["reliability", orgId, params],
    queryFn: ({ signal }) => getData(`/analytics/reliability?${params}`, ReliabilitySchema, signal),
  });
  const data = query.data;

  const reset = () => {
    setMachineId("");
    setLine("");
    setCriticality("");
    setFaultClass("");
    setFrom(daysAgo(180));
    setTo(today());
  };

  const exportRows = (): Record<string, unknown>[] => {
    if (!data) return [];
    switch (tab) {
      case "overview":
        return data.overview.faultDistribution.map((item) => ({ fault_class: item.faultClass, predictions: item.count }));
      case "patterns":
        return data.patterns.byLine.map((item) => ({ line: item.line, machines: item.machines, machines_with_flag: item.machinesWithFlag, flagged_predictions: item.flagged, cases: item.cases }));
      case "risk":
        return data.risk.items.map((item) => ({ machine: item.name, line: item.line, risk_score: item.riskScore, latest_prediction: item.latestFault, flagged_total: item.flaggedTotal, flagged_recent: item.flaggedRecent, criticality: item.criticality, basis: item.basis }));
      case "model":
        return data.model.confidence.buckets.map((item) => ({ confidence_bucket: item.bucket, predictions: item.count }));
      case "features":
        return [];
      case "maintenance":
        return data.maintenance.byLine.map((item) => ({ line: item.line, cases: item.cases, resolved: item.resolved, mttr_hours: item.mttrHours, repeat_cases: item.repeatCases }));
      case "failure":
        return data.failureIntelligence.records.map((item) => ({ machine: item.machineName, model: item.model, occurred_at: item.occurredAt, status: item.status, predicted_class: item.predictedClass, prediction_link: item.predictionLink, repair_record: item.resolution ?? item.title }));
      default:
        return [];
    }
  };

  const exportName = `feron-reliability-${tab}-${from}-to-${to}`;
  const exportDisabled = exportRows().length === 0;

  return (
    <ResponsiveContainer size="wide">
      <PageHeader
        eyebrow="Reliability intelligence"
        title="Analytics workspace"
        description="Failure patterns, risk priorities and model quality for rotating equipment. Every figure uses live organization records."
        actions={
          <>
            <Button variant="secondary" leadingIcon={<Download size={16} aria-hidden="true" />} disabled={exportDisabled} onClick={() => downloadCsv(exportName, exportRows())}>Export CSV</Button>
            <Button variant="ghost" onClick={reset}>Reset filters</Button>
          </>
        }
      />
      <div className="stack">
        <div className="admin-toolbar" aria-label="Analytics filters">
          <Input label="From" type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
          <Input label="To" type="date" value={to} min={from} max={today()} onChange={(event) => setTo(event.target.value)} />
          <Select
            label="Machine"
            value={machineId}
            placeholder="All machines"
            options={(data?.filters.options.machines ?? []).map((machine) => ({ value: machine.id, label: machine.name }))}
            onChange={(event) => setMachineId(event.target.value)}
          />
          <Select
            label="Line / location"
            value={line}
            placeholder="All lines"
            options={(data?.filters.options.lines ?? []).map((value) => ({ value, label: value }))}
            onChange={(event) => setLine(event.target.value)}
          />
          <Select
            label="Criticality"
            value={criticality}
            options={[{ value: "", label: "All levels" }, ...[5, 4, 3, 2, 1].map((value) => ({ value: String(value), label: `${value} / 5` }))]}
            onChange={(event) => setCriticality(event.target.value)}
          />
          <Select
            label="Fault class"
            value={faultClass}
            options={[{ value: "", label: "All classes" }, ...(data?.filters.options.faultClasses ?? []).map((value) => ({ value, label: label(value) }))]}
            onChange={(event) => setFaultClass(event.target.value)}
          />
        </div>

        <div className="rel-tabs" role="tablist" aria-label="Analytics sections">
          {TABS.map((item) => (
            <Button key={item.key} size="sm" variant={tab === item.key ? "primary" : "secondary"} role="tab" aria-selected={tab === item.key} onClick={() => setTab(item.key)}>
              {item.label}
            </Button>
          ))}
        </div>

        {query.isPending ? (
          <LoadingIndicator label="Loading reliability analytics" />
        ) : query.isError ? (
          <Card><ErrorState title="Reliability analytics unavailable" description="Organization records could not be loaded. No placeholder values are shown." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card>
        ) : !data ? (
          <Card><EmptyState title="No analytics data" description="Select a period with machines, predictions or maintenance cases." /></Card>
        ) : (
          <>
            {tab === "overview" ? <OverviewPanel data={data} onExport={() => downloadCsv(exportName, exportRows())} /> : null}
            {tab === "patterns" ? <PatternsPanel data={data} onExport={() => downloadCsv(exportName, exportRows())} /> : null}
            {tab === "risk" ? <RiskPanel data={data} /> : null}
            {tab === "model" ? <ModelPanel data={data} /> : null}
            {tab === "features" ? <FeaturesPanel data={data} /> : null}
            {tab === "maintenance" ? <MaintenancePanel data={data} /> : null}
            {tab === "failure" ? <FailurePanel data={data} onExport={() => downloadCsv(exportName, exportRows())} /> : null}
            <p className="workspace-footnote">
              <Info size={14} aria-hidden="true" />
              Period {new Date(data.period.from).toLocaleDateString()} to {new Date(data.period.to).toLocaleDateString()} · generated {new Date(data.generatedAt).toLocaleString()} · source: organization diagnostics, maintenance cases and machines. Predicted faults are model output, not confirmed failures.
            </p>
          </>
        )}
      </div>
    </ResponsiveContainer>
  );
}
