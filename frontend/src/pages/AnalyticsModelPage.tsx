import { useMemo } from "react";
import { Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { AnalyticsFilterBar } from "../components/analytics/AnalyticsFilterBar";
import { SavedViewsControl } from "../components/analytics/SavedViewsControl";
import { useReliabilityData } from "../lib/useReliabilityData";
import { ModelPanel, FeaturesPanel } from "../pages/ReliabilityAnalyticsPage";

export function AnalyticsModelPage() {
  const { filters, query, data } = useReliabilityData();
  const machines = data?.filters.options.machines ?? [];
  const lines = data?.filters.options.lines ?? [];
  const faultClasses = data?.filters.options.faultClasses ?? [];

  const unavailable = useMemo(() => {
    const items: { metric: string; reason: string }[] = [];
    for (const item of data?.overview.unavailable ?? []) items.push(item);
    for (const item of data?.maintenance.unavailable ?? []) items.push(item);
    for (const item of data?.features.unavailable ?? []) items.push({ metric: item, reason: "Needs retained signal data or a feature-importance export from the model artifact." });
    if (data?.model.metricsAvailable === false) items.push({ metric: "Classification metrics", reason: data.model.reason });
    if (data?.model.driftAvailable === false) items.push({ metric: "Drift monitoring", reason: "Drift needs a reference dataset and labels. Neither is stored, so no drift score is shown." });
    return items;
  }, [data]);

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Model and data quality" title="Model performance and data quality" description="Merged model metrics, feature availability and unavailable analyses." />
      <AnalyticsFilterBar machines={machines} lines={lines} faultClasses={faultClasses} />
      <SavedViewsControl page="/analytics/model" />
      {query.isPending ? (
        <LoadingIndicator label="Loading model analytics" />
      ) : query.isError ? (
        <Card><ErrorState title="Model analytics unavailable" description="Organization records could not be loaded." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card>
      ) : !data ? (
        <Card><EmptyState title="No model data" description="Select a period with predictions." /></Card>
      ) : (
        <div className="stack">
          <ModelPanel data={data} />
          <FeaturesPanel data={data} />
          <Card title="Unavailable metrics checklist">
            {unavailable.length ? (
              <ul className="rel-unavailable">
                {unavailable.map((item, index) => (
                  <li key={`${item.metric}-${index}`}>
                    <strong>{item.metric}</strong>
                    <span>{item.reason}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="workspace-muted">All listed metrics are available.</p>}
          </Card>
        </div>
      )}
    </ResponsiveContainer>
  );
}