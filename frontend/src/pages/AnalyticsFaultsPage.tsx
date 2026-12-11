import { useMemo, useState } from "react";
import { Download, ShieldAlert } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { AnalyticsFilterBar } from "../components/analytics/AnalyticsFilterBar";
import { useReliabilityData } from "../lib/useReliabilityData";
import { downloadCsv } from "../pages/ReliabilityAnalyticsPage";

type Breakdown = "line" | "model" | "records";

function label(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  return value.replaceAll("_", " ");
}

export function AnalyticsFaultsPage() {
  const { filters, query, data } = useReliabilityData();
  const [tab, setTab] = useState<Breakdown>("line");
  const machines = data?.filters.options.machines ?? [];
  const lines = data?.filters.options.lines ?? [];
  const faultClasses = data?.filters.options.faultClasses ?? [];

  const exportRows = useMemo(() => data?.failureIntelligence.records.map((item) => ({
    machine: item.machineName,
    model: item.model,
    occurred_at: item.occurredAt,
    status: item.status,
    predicted_class: item.predictedClass,
    prediction_link: item.predictionLink,
    repair_record: item.resolution ?? item.title,
  })) ?? [], [data]);

  const lineRows = data?.patterns.byLine ?? [];
  const modelRows = data?.patterns.byModel ?? [];
  const records = data?.failureIntelligence.records ?? [];

  const tabs: { key: Breakdown; text: string; count: number }[] = [
    { key: "line", text: "By line", count: lineRows.length },
    { key: "model", text: "By model", count: modelRows.length },
    { key: "records", text: "Failure records", count: records.length },
  ];

  return (
    <ResponsiveContainer size="wide">
      <PageHeader
        eyebrow="Faults and failures"
        title="Fault patterns and failure intelligence"
        description="Analyze fault concentration by line, manufacturer model and recurring machine failures."
        actions={
          <Button variant="secondary" leadingIcon={<Download size={16} aria-hidden="true" />} disabled={exportRows.length === 0} onClick={() => downloadCsv(`feron-analytics-faults-${filters.from}-to-${filters.to}`, exportRows)}>Export CSV</Button>
        }
      />
      <AnalyticsFilterBar machines={machines} lines={lines} faultClasses={faultClasses} />
      {query.isPending ? (
        <LoadingIndicator label="Loading fault analytics" />
      ) : query.isError ? (
        <Card><ErrorState title="Fault analytics unavailable" description="Organization records could not be loaded." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card>
      ) : !data ? (
        <Card><EmptyState title="No fault data" description="Select a period with predictions or cases." /></Card>
      ) : (
        <div className="stack">
          <div className="rel-split">
            <Card title="Recurring machine failures">
              {data.patterns.recurring.length ? (
                <ul className="rel-rows">
                  {data.patterns.recurring.slice(0, 8).map((item) => (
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

            <Card title="Prediction is not confirmation" className="rel-card--warning">
              <div className="rel-note rel-note--warning">
                <ShieldAlert size={18} aria-hidden="true" />
                <div>
                  <p>{data.failureIntelligence.caveat}</p>
                </div>
              </div>
            </Card>
          </div>

          <Card>
            <div className="rel-tabs--seg" role="tablist" aria-label="Failure breakdown views">
              {tabs.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  className="rel-seg"
                  aria-selected={tab === item.key}
                  onClick={() => setTab(item.key)}
                >
                  {item.text} ({item.count})
                </button>
              ))}
            </div>

            {tab === "line" ? (
              lineRows.length ? (
                <div className="workspace-table-desktop">
                  <table className="rel-table">
                    <thead><tr><th>Line / location</th><th>Machines</th><th>Machines with a flag</th><th>Flagged predictions</th><th>Cases</th></tr></thead>
                    <tbody>
                      {lineRows.map((item) => (
                        <tr key={item.line}><td>{item.line}</td><td>{item.machines}</td><td>{item.machinesWithFlag}</td><td>{item.flagged}</td><td>{item.cases}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState title="No line data" description="Machines need a location before faults can be grouped by line." />
            ) : null}

            {tab === "model" ? (
              modelRows.length ? (
                <div className="workspace-table-desktop">
                  <table className="rel-table">
                    <thead><tr><th>Manufacturer</th><th>Model</th><th>Machines</th><th>Flagged</th><th>Cases</th></tr></thead>
                    <tbody>
                      {modelRows.map((item) => (
                        <tr key={`${item.manufacturer}-${item.model}`}><td>{item.manufacturer}</td><td>{item.model}</td><td>{item.machines}</td><td>{item.flagged}</td><td>{item.cases}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState title="No model data" description="Record manufacturer and model on machines to compare them." />
            ) : null}

            {tab === "records" ? (
              records.length ? (
                <>
                  <div className="workspace-table-desktop">
                    <table className="rel-table">
                      <thead><tr><th>Machine</th><th>Date</th><th>Status</th><th>Predicted class</th><th>Link</th><th>Repair record</th></tr></thead>
                      <tbody>
                        {records.map((record) => (
                          <tr key={record.caseId}>
                            <td>{record.machineName}</td>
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
                    {records.map((record) => (
                      <div key={record.caseId} className="workspace-mobile-card">
                        <div className="row"><strong>{record.machineName}</strong><Badge tone={record.status === "OPEN" ? "warning" : "success"}>{record.status}</Badge></div>
                        <span>{record.model ?? "Model not recorded"} · {new Date(record.occurredAt).toLocaleDateString()}</span>
                        <small>{record.resolution ?? record.title}</small>
                      </div>
                    ))}
                  </div>
                </>
              ) : <EmptyState title="No combined records" description="Record a maintenance case to combine prediction, repair notes and timing." />
            ) : null}
          </Card>

          <div className="rel-note">
            <ShieldAlert size={18} aria-hidden="true" />
            <div>
              <strong>Seasonal and operating-condition correlations</strong>
              <p>{data.patterns.correlations.reason}</p>
            </div>
          </div>
        </div>
      )}
    </ResponsiveContainer>
  );
}
