import { AlertTriangle } from "lucide-react";
import { Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { AnalyticsFilterBar } from "../components/analytics/AnalyticsFilterBar";
import { useReliabilityData } from "../lib/useReliabilityData";

function number(value: number | null | undefined, digits = 1, suffix = ""): string {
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

export function AnalyticsModelPage() {
  const { filters, query, data } = useReliabilityData();
  const machines = data?.filters.options.machines ?? [];
  const lines = data?.filters.options.lines ?? [];
  const faultClasses = data?.filters.options.faultClasses ?? [];

  const buckets = data?.model.confidence.buckets ?? [];
  const maxBucket = Math.max(...buckets.map((item) => item.count), 1);

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Model and data quality" title="Model performance and data quality" description="Confidence distribution, active model versions and data coverage boundaries." />
      <AnalyticsFilterBar machines={machines} lines={lines} faultClasses={faultClasses} />
      {query.isPending ? (
        <LoadingIndicator label="Loading model analytics" />
      ) : query.isError ? (
        <Card><ErrorState title="Model analytics unavailable" description="Organization records could not be loaded." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card>
      ) : !data ? (
        <Card><EmptyState title="No model data" description="Select a period with predictions." /></Card>
      ) : (
        <div className="stack">
          <section className="rel-metrics rel-metrics--four" aria-label="Model summary">
            <Metric label="Possible false-healthy" value={String(data.model.falseHealthy.possibleFalseHealthy)} note={`of ${data.model.falseHealthy.healthyPredictions} healthy predictions`} warning={data.model.falseHealthy.possibleFalseHealthy > 0} />
            <Metric label="Review rate" value={number(data.model.falseHealthy.rate, 1, "%")} note={`Case within ${data.model.falseHealthy.windowDays} days`} />
            <Metric label="Average confidence" value={number(data.model.confidence.average, 2)} note="Score of the selected class" />
            <Metric label="Model versions" value={String(data.model.versions.length)} note={data.model.dataset ? `${data.model.dataset.records} records in this period` : "No prediction records"} />
          </section>

          <div className="rel-split">
            <Card title="Prediction confidence distribution">
              {data.model.confidence.available && buckets.length ? (
                <div className="rel-bars">
                  {buckets.map((item) => (
                    <div className="rel-bar" key={item.bucket}>
                      <div className="rel-bar__head">
                        <span>{item.bucket}</span>
                        <span className="rel-bar__value">{item.count} predictions</span>
                      </div>
                      <div className="rel-bar__track">
                        <div className="rel-bar__fill rel-bar__fill--warning" style={{ width: `${Math.max((item.count / maxBucket) * 100, 2)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No confidence values" description="Completed predictions with a stored score appear here." />}
            </Card>

            <Card title="Model versions and drift">
              <div className="stack">
                {data.model.versions.length ? (
                  <ul className="rel-rows">
                    {data.model.versions.map((item) => (
                      <li className="rel-row" key={item.version}>
                        <div className="rel-row__text">
                          <span className="rel-row__title">{item.version}</span>
                          <span className="rel-row__meta">Active in this period</span>
                        </div>
                        <span className="rel-row__value">{item.count} predictions</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="workspace-muted">No model version is recorded on predictions.</p>}
                <p className="workspace-muted">{data.model.dataset ? `Prediction records: ${data.model.dataset.records}. First: ${data.model.dataset.firstAt ? new Date(data.model.dataset.firstAt).toLocaleDateString() : "—"}. Last: ${data.model.dataset.lastAt ? new Date(data.model.dataset.lastAt).toLocaleDateString() : "—"}.` : "No evaluation period is stored."}</p>
                <div className="rel-note rel-note--warning">
                  <AlertTriangle size={18} aria-hidden="true" />
                  <div>
                    <strong>Drift monitoring is not available</strong>
                    <p>Drift needs a reference dataset and labels. Neither is stored, so no drift score is shown.</p>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
    </ResponsiveContainer>
  );
}
