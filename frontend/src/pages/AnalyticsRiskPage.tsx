import { useState } from "react";
import { Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { AnalyticsFilterBar } from "../components/analytics/AnalyticsFilterBar";
import { SavedViewsControl } from "../components/analytics/SavedViewsControl";
import { MachineDrawer } from "../components/analytics/MachineDrawer";
import { useReliabilityData } from "../lib/useReliabilityData";
import { RiskPanel } from "../pages/ReliabilityAnalyticsPage";

export function AnalyticsRiskPage() {
  const { filters, query, data } = useReliabilityData();
  const [drawerMachine, setDrawerMachine] = useState<string | null>(null);
  const machines = data?.filters.options.machines ?? [];
  const lines = data?.filters.options.lines ?? [];
  const faultClasses = data?.filters.options.faultClasses ?? [];

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Predictive risk" title="Risk prioritisation" description="Machine risk ranking, early warnings and signal findings." />
      <AnalyticsFilterBar machines={machines} lines={lines} faultClasses={faultClasses} />
      <SavedViewsControl page="/analytics/risk" />
      {query.isPending ? (
        <LoadingIndicator label="Loading risk analytics" />
      ) : query.isError ? (
        <Card><ErrorState title="Risk analytics unavailable" description="Organization records could not be loaded." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card>
      ) : !data ? (
        <Card><EmptyState title="No risk data" description="Select a period with machines or predictions." /></Card>
      ) : (
        <RiskPanel data={data} onMachineClick={setDrawerMachine} />
      )}
      <MachineDrawer open={Boolean(drawerMachine)} machineId={drawerMachine} onClose={() => setDrawerMachine(null)} riskItem={data?.risk.items.find((item) => item.machineId === drawerMachine)} />
    </ResponsiveContainer>
  );
}