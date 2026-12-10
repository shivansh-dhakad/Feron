import { useMemo } from "react";
import { Download } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { AnalyticsFilterBar } from "../components/analytics/AnalyticsFilterBar";
import { SavedViewsControl } from "../components/analytics/SavedViewsControl";
import { useReliabilityData } from "../lib/useReliabilityData";
import { downloadCsv } from "../pages/ReliabilityAnalyticsPage";
import { MonthlyChart, OverviewPanel } from "../pages/ReliabilityAnalyticsPage";

export function AnalyticsOverviewPage() {
  const { filters, query, data } = useReliabilityData();

  const exportRows = useMemo(() => data?.overview.faultDistribution.map((item) => ({ fault_class: item.faultClass, predictions: item.count })) ?? [], [data]);
  const machines = data?.filters.options.machines ?? [];
  const lines = data?.filters.options.lines ?? [];
  const faultClasses = data?.filters.options.faultClasses ?? [];

  return (
    <ResponsiveContainer size="wide">
      <PageHeader
        eyebrow="Reliability intelligence"
        title="Analytics overview"
        description="Failure patterns, risk priorities and model quality for rotating equipment. Every figure uses live organization records."
        actions={
          <>
            <Button variant="secondary" leadingIcon={<Download size={16} aria-hidden="true" />} disabled={exportRows.length === 0} onClick={() => downloadCsv(`feron-analytics-overview-${filters.from}-to-${filters.to}`, exportRows)}>Export CSV</Button>
          </>
        }
      />
      <AnalyticsFilterBar machines={machines} lines={lines} faultClasses={faultClasses} />
      <SavedViewsControl page="/analytics" />
      {query.isPending ? (
        <LoadingIndicator label="Loading reliability analytics" />
      ) : query.isError ? (
        <Card><ErrorState title="Reliability analytics unavailable" description="Organization records could not be loaded. No placeholder values are shown." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card>
      ) : !data ? (
        <Card><EmptyState title="No analytics data" description="Select a period with machines, predictions or maintenance cases." /></Card>
      ) : (
        <div className="stack">
          <OverviewPanel data={data} onExport={() => downloadCsv(`feron-analytics-overview-${filters.from}-to-${filters.to}`, exportRows)} />
          <div className="grid grid--2">
            <Card title="Fault frequency over time">
              {data.patterns.monthly.length ? <MonthlyChart rows={data.patterns.monthly} /> : <EmptyState title="No monthly history" description="Predictions in the selected period will build this trend." />}
            </Card>
            <Card title="Needs attention">
              {data.risk.earlyWarnings.length ? (
                <ul className="workspace-record-list">
                  {data.risk.earlyWarnings.map((item) => (
                    <li key={item.machineId}>
                      <div><strong>{item.name}</strong><small>{item.message}</small></div>
                      <Badge tone={item.riskScore >= 75 ? "danger" : "warning"}>Score {item.riskScore}</Badge>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No early warnings" description="Machines above the risk threshold appear here." />}
            </Card>
          </div>
          <Card title="Fault concentration by line">
            {data.patterns.byLine.length ? (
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
            ) : <EmptyState title="No line data" description="Machines need a location before faults can be grouped by line." />}
            {data.patterns.byLine.length ? (
              <div className="workspace-mobile-list">
                {data.patterns.byLine.map((item) => (
                  <div key={item.line} className="workspace-mobile-card">
                    <strong>{item.line}</strong>
                    <span>{item.machines} machines · {item.machinesWithFlag} with a flag</span>
                    <span>{item.flagged} flagged predictions · {item.cases} cases</span>
                  </div>
                ))}
              </div>
            ) : null}
          </Card>
        </div>
      )}
    </ResponsiveContainer>
  );
}