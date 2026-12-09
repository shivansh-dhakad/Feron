import { Link } from "react-router-dom";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer as ChartContainer,
  Tooltip,
  XAxis,
  YAxis,
  Bar,
  BarChart,
} from "recharts";
import { Badge } from "../ui";
import {
  CONFIDENCE_NOTE,
  confidenceLabel,
  magnitudeSpectrum,
  prettyFault,
  signalStats,
  suggestedNextStep,
  validationSummary,
  type CitedEvidence,
  type PriorityItem,
  type ReportFields,
  type SignalStats,
} from "../../lib/engineer";

export function TaskLinks({ items, empty }: { items: PriorityItem[]; empty: string }) {
  if (!items.length) return <p className="workspace-muted">{empty}</p>;
  return (
    <div className="eng-list">
      {items.map((item) => (
        <Link key={item.id} to={item.href} className="workspace-select-card">
          <span>
            <strong>{item.title}</strong>
            <small>{item.detail}</small>
          </span>
          <Badge tone={item.tone}>{item.badge}</Badge>
        </Link>
      ))}
    </div>
  );
}

export function EvidenceList({ items, abstained }: { items: CitedEvidence[]; abstained?: boolean }) {
  if (!items.length || abstained) {
    return (
      <p className="workspace-callout">
        Sufficient evidence is unavailable. No maintenance procedure is suggested beyond what a cited source supports.
        {abstained ? " The assistant abstained because the retrieved material does not support a technical claim." : ""}
      </p>
    );
  }
  return (
    <div className="eng-list">
      {items.map((item) => (
        <article key={item.id} className="workspace-evidence-card">
          <div className="workspace-card-heading">
            <strong>{item.document}</strong>
            <Badge tone={item.basis === "Model output" ? "warning" : item.basis === "Historical record" ? "info" : "neutral"}>{item.basis}</Badge>
          </div>
          <dl className="workspace-details workspace-details--compact">
            <div><dt>Page or section</dt><dd>{item.location}</dd></div>
            <div><dt>Relevance</dt><dd>{item.relevance}</dd></div>
          </dl>
          <p>{item.excerpt}</p>
          {item.href ? <Link className="workspace-text-link" to={item.href}>Open in document viewer</Link> : <small>No document viewer link was returned with this citation.</small>}
        </article>
      ))}
    </div>
  );
}

export function SignalFacts({ signal }: { signal: number[] }) {
  const stats = signalStats(signal);
  const validation = validationSummary(stats);
  return (
    <div className="stack">
      <p className={validation.ok ? "workspace-success" : "workspace-error"} role="status">{validation.message}</p>
      <dl className="workspace-details workspace-details--compact">
        <Stat label="Samples" value={stats.count.toLocaleString()} />
        <Stat label="RMS" value={formatNum(stats.rms)} />
        <Stat label="Peak" value={formatNum(stats.peak)} />
        <Stat label="Crest factor" value={formatNum(stats.crest)} />
        <Stat label="Mean" value={formatNum(stats.mean)} />
      </dl>
    </div>
  );
}

export function SignalCharts({ signal }: { signal: number[] }) {
  const time = signal.slice(0, 256).map((value, index) => ({ sample: index + 1, amplitude: value }));
  const spectrum = magnitudeSpectrum(signal);
  return (
    <div className="eng-charts">
      <div>
        <h3 className="workspace-subtitle">Time domain</h3>
        <div className="workspace-chart workspace-chart--signal">
          <ChartContainer width="100%" height="100%">
            <LineChart data={time}>
              <CartesianGrid stroke="var(--color-border)" />
              <XAxis dataKey="sample" tick={{ fill: "var(--color-text-muted)", fontSize: 10 }} />
              <YAxis tick={{ fill: "var(--color-text-muted)", fontSize: 10 }} width={36} />
              <Tooltip />
              <Line type="monotone" dataKey="amplitude" dot={false} stroke="var(--chart-1)" strokeWidth={1.5} />
            </LineChart>
          </ChartContainer>
        </div>
      </div>
      <div>
        <h3 className="workspace-subtitle">Frequency domain</h3>
        <div className="workspace-chart workspace-chart--signal">
          <ChartContainer width="100%" height="100%">
            <LineChart data={spectrum}>
              <CartesianGrid stroke="var(--color-border)" />
              <XAxis dataKey="hz" tick={{ fill: "var(--color-text-muted)", fontSize: 10 }} unit=" Hz" />
              <YAxis tick={{ fill: "var(--color-text-muted)", fontSize: 10 }} width={36} />
              <Tooltip formatter={(value) => [Number(value).toFixed(4), "Magnitude"]} />
              <Line type="monotone" dataKey="magnitude" dot={false} stroke="var(--chart-2, var(--color-accent))" strokeWidth={1.5} />
            </LineChart>
          </ChartContainer>
        </div>
      </div>
    </div>
  );
}

export function PredictionPanel({
  machineName,
  fault,
  confidence,
  probabilities,
  previous,
}: {
  machineName: string;
  fault: string;
  confidence: number | null;
  probabilities?: Record<string, number>;
  previous?: { fault: string | null; confidence: number | null; at?: string | null } | null;
}) {
  const attention = fault !== "healthy";
  const shares = Object.entries(probabilities ?? {}).map(([name, value]) => ({
    fault: prettyFault(name),
    share: value * 100,
  }));
  return (
    <div className="stack">
      <div className="workspace-result-head">
        <span className="workspace-result-label">{machineName}</span>
        <strong>{attention ? "Attention required" : "No fault class flagged"}</strong>
        <span>{prettyFault(fault)}</span>
        <Badge tone={attention ? "warning" : "success"}>Illustrative prediction — not a confirmed diagnosis</Badge>
      </div>
      <dl className="workspace-details workspace-details--compact">
        <div>
          <dt>Model confidence</dt>
          <dd>{confidenceLabel(confidence)}</dd>
        </div>
        <div>
          <dt>Previous class</dt>
          <dd>{previous ? prettyFault(previous.fault) : "No earlier prediction"}</dd>
        </div>
        <div>
          <dt>Previous confidence</dt>
          <dd>{previous ? confidenceLabel(previous.confidence) : "—"}</dd>
        </div>
        <div>
          <dt>Previous run</dt>
          <dd>{previous?.at ? new Date(previous.at).toLocaleString() : "—"}</dd>
        </div>
      </dl>
      <p className="workspace-callout">{CONFIDENCE_NOTE}</p>
      <div>
        <h3 className="workspace-subtitle">Suggested next step</h3>
        <p>{suggestedNextStep(fault)}</p>
      </div>
      {shares.length ? (
        <div>
          <h3 className="workspace-subtitle">Class shares from the model</h3>
          <p className="workspace-muted">These shares are model outputs. They are kept separate from model confidence and from any engineer finding.</p>
          <div className="workspace-chart">
            <ChartContainer width="100%" height="100%">
              <BarChart data={shares} layout="vertical" margin={{ left: 8, right: 12 }}>
                <CartesianGrid stroke="var(--color-border)" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                <YAxis type="category" dataKey="fault" width={108} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                <Tooltip formatter={(value) => [`${Number(value).toFixed(1)}%`, "Class share"]} />
                <Bar dataKey="share" name="Class share" fill="var(--color-accent)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ChartContainer>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function InvestigationReport({ report }: { report: ReportFields }) {
  const rows: [string, string][] = [
    ["Machine", report.machine],
    ["ML prediction", report.prediction],
    ["Model confidence", report.confidence],
    ["Supporting evidence", report.evidence],
    ["AI hypotheses", report.hypotheses],
    ["Inspection performed", report.inspection],
    ["Confirmed fault", report.confirmed],
    ["Corrective action", report.action],
    ["Outcome", report.outcome],
  ];
  return (
    <div className="stack">
      <p className="workspace-muted">The model class, the assistant hypothesis and the engineer’s confirmed fault stay in separate fields.</p>
      <div className="workspace-table-desktop">
        <table className="schema-table eng-report">
          <tbody>
            {rows.map(([field, value]) => (
              <tr key={field}>
                <th scope="row">{field}</th>
                <td>{value || "Not recorded"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="workspace-mobile-list">
        {rows.map(([field, value]) => (
          <article key={field} className="workspace-mobile-card">
            <strong>{field}</strong>
            <p>{value || "Not recorded"}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

export function formatStat(stats: SignalStats, key: keyof Pick<SignalStats, "rms" | "peak" | "crest" | "mean">): string {
  return formatNum(stats[key]);
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}

function formatNum(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return value.toFixed(3);
}
