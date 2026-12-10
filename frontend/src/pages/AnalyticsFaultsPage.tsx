import { useMemo } from "react";
import { Download } from "lucide-react";
import { Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { AnalyticsFilterBar } from "../components/analytics/AnalyticsFilterBar";
import { SavedViewsControl } from "../components/analytics/SavedViewsControl";
import { useReliabilityData } from "../lib/useReliabilityData";
import { PatternsPanel, FailurePanel, downloadCsv } from "../pages/ReliabilityAnalyticsPage";

export function AnalyticsFaultsPage() {
  const { filters, query, data } = useReliabilityData();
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

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Faults and failures" title="Fault patterns and failure intelligence" description="Merged fault frequency, line concentration and combined failure records." />
      <AnalyticsFilterBar machines={machines} lines={lines} faultClasses={faultClasses} />
      <SavedViewsControl page="/analytics/faults" />
      {query.isPending ? (
        <LoadingIndicator label="Loading fault analytics" />
      ) : query.isError ? (
        <Card><ErrorState title="Fault analytics unavailable" description="Organization records could not be loaded." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card>
      ) : !data ? (
        <Card><EmptyState title="No fault data" description="Select a period with predictions or cases." /></Card>
      ) : (
        <div className="stack">
          <PatternsPanel data={data} onExport={() => downloadCsv(`feron-analytics-faults-${filters.from}-to-${filters.to}`, data.patterns.byLine.map((item) => ({ line: item.line, machines: item.machines, machines_with_flag: item.machinesWithFlag, flagged_predictions: item.flagged, cases: item.cases })))} />
          <FailurePanel data={data} onExport={() => downloadCsv(`feron-analytics-faults-${filters.from}-to-${filters.to}`, exportRows)} />
        </div>
      )}
    </ResponsiveContainer>
  );
}