import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Plus, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { ApiClientError, apiMutate } from "../lib/api";
import { CaseSchema, DiagnosticSchema, InvestigationSchema, MachineSchema, ReportSchema, getData } from "../lib/workspace";

const MachineListSchema = z.object({ items: z.array(MachineSchema), total: z.number() });
const DiagnosticListSchema = z.array(DiagnosticSchema);
const InvestigationListSchema = z.object({ items: z.array(InvestigationSchema) });
const CaseListSchema = z.array(CaseSchema);
const ReportListSchema = z.array(ReportSchema);
const ReportResponseSchema = z.object({ success: z.literal(true), data: ReportSchema }).passthrough();

const DEMO_REPORTS = [
  { name: "Bearing vibration analysis · demo", reportType: "diagnostic_summary", payload: { demo: true, machines: 30, healthy: 18, attention: 9, notAssessed: 3, avgConfidence: 0.87 } },
  { name: "Maintenance overview · demo", reportType: "maintenance_summary", payload: { demo: true, openCases: 12, resolved: 9, avgRepairHours: 4.2, downtimeHours: 56.5 } },
  { name: "Knowledge coverage · demo", reportType: "knowledge_summary", payload: { demo: true, documents: 7, chunks: 22, ready: 6, processing: 1 } },
  { name: "Fleet health by production line · demo", reportType: "fleet_health", payload: { demo: true, lineAHealthy: 8, lineAFlagged: 2, lineBHealthy: 6, lineBFlagged: 3, lineCHealthy: 4, lineCFlagged: 1 } },
  { name: "Overdue work orders · demo", reportType: "work_order_summary", payload: { demo: true, overdue: 4, oldestOpenDays: 19, highPriority: 3, awaitingClosureApproval: 2 } },
  { name: "Investigation outcomes · demo", reportType: "investigation_summary", payload: { demo: true, completed: 14, approved: 9, awaitingReview: 3, abstained: 2 } },
] as const;

function downloadJson(name: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "feron-report"}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function humanize(key: string): string {
  return key.replace(/([A-Z])/g, " $1").replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
}

function PayloadPreview({ payload }: { payload: unknown }) {
  if (payload !== null && typeof payload === "object" && !Array.isArray(payload)) {
    const entries = Object.entries(payload as Record<string, unknown>);
    if (entries.length && entries.every(([, value]) => ["string", "number", "boolean"].includes(typeof value))) {
      return (
        <dl className="workspace-details">
          {entries.map(([key, value]) => <div key={key}><dt>{humanize(key)}</dt><dd>{String(value)}</dd></div>)}
        </dl>
      );
    }
  }
  return <div className="workspace-report-preview"><pre>{JSON.stringify(payload, null, 2)}</pre></div>;
}

export function ReportsPage() {
  const { activeOrganization, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canCreate = hasPermission("reports:create");
  const canExport = hasPermission("reports:export");
  const orgId = activeOrganization?.organizationId;
  const reportsQuery = useQuery({ queryKey: ["workspace", "reports", orgId], queryFn: ({ signal }) => getData("/reports", ReportListSchema, signal) });
  const machinesQuery = useQuery({ queryKey: ["workspace", "machines", orgId], queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal) });
  const diagnosticsQuery = useQuery({ queryKey: ["workspace", "diagnostics", orgId], queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal) });
  const investigationsQuery = useQuery({ queryKey: ["workspace", "investigations", orgId], queryFn: ({ signal }) => getData("/investigations?page=1&pageSize=100", InvestigationListSchema, signal) });
  const casesQuery = useQuery({ queryKey: ["workspace", "cases", orgId], queryFn: ({ signal }) => getData("/maintenance-cases", CaseListSchema, signal) });
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const selectedReport = reportsQuery.data?.find((report) => report.id === selectedId);
  const isPending = reportsQuery.isPending || machinesQuery.isPending || diagnosticsQuery.isPending || investigationsQuery.isPending || casesQuery.isPending;
  const hasError = reportsQuery.isError || machinesQuery.isError || diagnosticsQuery.isError || investigationsQuery.isError || casesQuery.isError;

  const summary = useMemo(() => ({
    generatedAt: new Date().toISOString(),
    organization: activeOrganization?.organizationName ?? "Active organization",
    recordLimitPerResource: 100,
    machines: machinesQuery.data?.items ?? [],
    diagnostics: diagnosticsQuery.data ?? [],
    investigations: investigationsQuery.data?.items ?? [],
    maintenanceCases: casesQuery.data ?? [],
  }), [activeOrganization?.organizationName, machinesQuery.data?.items, diagnosticsQuery.data, investigationsQuery.data?.items, casesQuery.data]);

  async function generateDemoReports() {
    setError(null);
    setNotice(null);
    setDemoLoading(true);
    try {
      for (const demo of DEMO_REPORTS) {
        await apiMutate("POST", "/reports", { schema: ReportResponseSchema, body: demo });
      }
      setNotice(`${DEMO_REPORTS.length} demo reports added. They are labelled "demo" and contain sample figures.`);
      await queryClient.invalidateQueries({ queryKey: ["workspace", "reports"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "Demo reports could not be added.");
    } finally {
      setDemoLoading(false);
    }
  }

  async function generateReport() {
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      const report = await apiMutate("POST", "/reports", {
        schema: ReportResponseSchema,
        body: { name: `Operations summary · ${new Date().toLocaleDateString()}`, reportType: "operations_summary", payload: summary },
      });
      setSelectedId(report.data.id);
      setNotice("Report snapshot generated from the current organization records.");
      await queryClient.invalidateQueries({ queryKey: ["workspace", "reports"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "The report could not be generated.");
    } finally {
      setCreating(false);
    }
  }

  const refresh = () => void Promise.all([reportsQuery.refetch(), machinesQuery.refetch(), diagnosticsQuery.refetch(), investigationsQuery.refetch(), casesQuery.refetch()]);

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Operational reporting" title="Reports" description="Generate a point-in-time report from organization records, review it, and export a JSON copy." actions={canCreate ? <div className="row"><Button leadingIcon={<Plus size={16} aria-hidden="true" />} loading={creating} disabled={isPending || hasError} onClick={() => void generateReport()}>Generate report</Button><Button variant="secondary" loading={demoLoading} onClick={() => void generateDemoReports()}>Add demo reports</Button></div> : undefined} />
      <div className="stack">
        {notice ? <p className="workspace-success" role="status">{notice}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}
        {isPending ? <LoadingIndicator label="Loading reports and live organization records" /> : hasError ? <Card><ErrorState title="Report data unavailable" description="One or more organization records could not be loaded. Reports are not generated from placeholder data." action={<Button variant="secondary" onClick={refresh}>Retry</Button>} /></Card> : <>
          <div className="grid grid--2">
            <Card title="Current source data"><div className="stack"><div className="workspace-summary-tiles"><div className="workspace-summary-tile"><strong>{machinesQuery.data?.total ?? 0}</strong><span>Machines</span></div><div className="workspace-summary-tile"><strong>{diagnosticsQuery.data?.length ?? 0}</strong><span>Diagnostics</span></div><div className="workspace-summary-tile"><strong>{investigationsQuery.data?.items.length ?? 0}</strong><span>Investigations</span></div><div className="workspace-summary-tile"><strong>{casesQuery.data?.length ?? 0}</strong><span>Maintenance cases</span></div></div><p className="workspace-muted">A generated report stores a snapshot of the records available to your active organization.</p></div></Card>
            <Card title="Report export"><div className="stack"><p>Exports contain the saved report payload as JSON and stay in your browser.</p>{selectedReport && canExport ? <Button variant="secondary" leadingIcon={<Download size={16} aria-hidden="true" />} onClick={() => downloadJson(selectedReport.name, selectedReport)}>Download selected report</Button> : <p className="workspace-muted">Select a report below to enable export.</p>}<Button variant="ghost" leadingIcon={<Printer size={15} aria-hidden="true" />} onClick={() => window.print()}>Print this page</Button></div></Card>
          </div>
          <Card title="Saved reports" headerAction={<Button size="sm" variant="ghost" onClick={refresh}>Refresh</Button>}>
            {reportsQuery.data?.length ? <div className="workspace-card-grid">{reportsQuery.data.map((report) => <article key={report.id} className={`workspace-report-card${selectedId === report.id ? " is-selected" : ""}`}><div className="workspace-card-heading"><FileText size={17} aria-hidden="true" /><strong>{report.name}</strong><Badge tone="neutral">{report.status}</Badge></div><p>{report.reportType.replaceAll("_", " ")}</p><small>{report.createdAt ? new Date(report.createdAt).toLocaleString() : "Created time unavailable"}</small><div className="row"><Button size="sm" variant="secondary" onClick={() => setSelectedId(report.id)}>View details</Button>{canExport ? <Button size="sm" variant="ghost" leadingIcon={<Download size={14} aria-hidden="true" />} onClick={() => downloadJson(report.name, report)}>Export JSON</Button> : null}</div></article>)}</div> : <EmptyState title="No reports generated" description="Generate an operations summary, or add demo reports to preview the layout." />}
          </Card>
          {selectedReport ? <Card title={`Report preview · ${selectedReport.name}`}><PayloadPreview payload={selectedReport.payload} /></Card> : null}
        </>}
      </div>
    </ResponsiveContainer>
  );
}