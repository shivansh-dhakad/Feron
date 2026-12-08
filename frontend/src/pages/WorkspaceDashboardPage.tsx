import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowRight, ClipboardList, Cog, FileText, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer as ChartContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { z } from "zod";
import { Button, Card, EmptyState, ErrorState, PageHeader, ResponsiveContainer, Skeleton } from "../components/ui";
import { apiGet } from "../lib/api";
import {
  CaseSchema,
  DiagnosticSchema,
  InvestigationSchema,
  MachineSchema,
  getData,
} from "../lib/workspace";

const MachineListSchema = z.object({ items: z.array(MachineSchema), total: z.number() });
const DiagnosticListSchema = z.array(DiagnosticSchema);
const InvestigationListSchema = z.object({ items: z.array(InvestigationSchema) });
const CaseListSchema = z.array(CaseSchema);
const ReadinessSchema = z.object({
  status: z.enum(["ready", "not_ready"]),
  checks: z.array(z.object({
    name: z.string(),
    status: z.enum(["up", "down"]),
    latencyMs: z.number().nullable(),
    error: z.string().optional(),
  })),
});

function Metric({ label, value, note, icon: Icon }: { label: string; value: string | number; note: string; icon: typeof Cog }) {
  return (
    <Card>
      <div className="workspace-metric">
        <span className="workspace-metric__icon"><Icon size={20} aria-hidden="true" /></span>
        <span className="workspace-metric__label">{label}</span>
        <strong>{value}</strong>
        <small>{note}</small>
      </div>
    </Card>
  );
}

export function WorkspaceDashboardPage() {
  const machines = useQuery({
    queryKey: ["workspace", "machines"],
    queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal),
  });
  const diagnostics = useQuery({
    queryKey: ["workspace", "diagnostics"],
    queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal),
  });
  const investigations = useQuery({
    queryKey: ["workspace", "investigations"],
    queryFn: ({ signal }) => getData("/investigations?page=1&pageSize=100", InvestigationListSchema, signal),
  });
  const cases = useQuery({
    queryKey: ["workspace", "cases"],
    queryFn: ({ signal }) => getData("/maintenance-cases", CaseListSchema, signal),
  });
  const readiness = useQuery({
    queryKey: ["workspace", "system-readiness"],
    queryFn: async ({ signal }) => {
      const response = await apiGet("/health/ready", {
        schema: z.object({ success: z.literal(true), data: ReadinessSchema, meta: z.object({ requestId: z.string() }).passthrough() }),
        acceptStatuses: [503],
        signal,
      });
      return response.data;
    },
    refetchInterval: 30_000,
  });

  const refresh = () => {
    void Promise.all([machines.refetch(), diagnostics.refetch(), investigations.refetch(), cases.refetch(), readiness.refetch()]);
  };
  const isPending = machines.isPending || diagnostics.isPending || investigations.isPending || cases.isPending || readiness.isPending;
  const hasError = machines.isError || diagnostics.isError || investigations.isError || cases.isError || readiness.isError;
  const activeInvestigations = investigations.data?.items.filter((item) => !["APPROVED", "CLOSED"].includes(item.status)) ?? [];
  const latestDiagnosticByMachine = new Map<string, z.infer<typeof DiagnosticSchema>>();
  for (const diagnostic of diagnostics.data ?? []) {
    if (!latestDiagnosticByMachine.has(diagnostic.machineId)) {
      latestDiagnosticByMachine.set(diagnostic.machineId, diagnostic);
    }
  }
  const conditionSummary = (machines.data?.items ?? []).reduce<Record<string, number>>((summary, machine) => {
    const latest = latestDiagnosticByMachine.get(machine.id);
    const condition = !latest || latest.status !== "COMPLETED"
      ? "Not assessed"
      : latest.faultClass === "healthy"
        ? "Healthy"
        : "Review recommended";
    summary[condition] = (summary[condition] ?? 0) + 1;
    return summary;
  }, {});
  const recentDiagnostics = diagnostics.data?.slice(0, 5) ?? [];
  const recentCases = cases.data?.slice(0, 5) ?? [];

  return (
    <ResponsiveContainer size="wide">
      <PageHeader
        eyebrow="Operations"
        title="Overview"
        description="A live snapshot of machines, diagnostic activity, and service readiness for your organization."
        actions={<Button variant="secondary" leadingIcon={<Activity size={16} aria-hidden="true" />} onClick={refresh}>Refresh data</Button>}
      />
      {isPending ? (
        <div className="stack" aria-busy="true" aria-label="Loading workspace overview">
          <div className="grid grid--2 workspace-metrics">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} height="7rem" />)}</div>
          <Skeleton height="18rem" />
        </div>
      ) : hasError ? (
        <Card><ErrorState title="Overview data unavailable" description="Some workspace data could not be loaded. Check your connection and permissions, then retry." action={<Button variant="secondary" onClick={refresh}>Retry</Button>} /></Card>
      ) : (
        <div className="stack">
          <div className="grid grid--2 workspace-metrics">
            <Metric label="Registered machines" value={machines.data?.total ?? 0} note="Active organization assets" icon={Cog} />
            <Metric label="Recent diagnostics" value={diagnostics.data?.length ?? 0} note="Latest 100 records" icon={Activity} />
            <Metric label="Active investigations" value={activeInvestigations.length} note="Awaiting progress or review" icon={ShieldAlert} />
            <Metric label="Maintenance cases" value={cases.data?.filter((item) => item.status === "OPEN").length ?? 0} note="Currently open" icon={ClipboardList} />
          </div>

          <div className="grid grid--2">
            <Card title="Machine condition summary">
              {machines.data?.items.length ? (
                <div className="workspace-chart">
                  <ChartContainer width="100%" height="100%">
                    <BarChart data={Object.entries(conditionSummary).map(([condition, count]) => ({ condition, count }))} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
                      <CartesianGrid stroke="var(--color-border)" vertical={false} />
                      <XAxis dataKey="condition" tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Machines" fill="var(--color-accent)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ChartContainer>
                </div>
              ) : <EmptyState title="No machines registered" description="Add an asset to begin tracking condition and maintenance." action={<Link className="btn btn--secondary" to="/machines">Open machine management</Link>} />}
            </Card>
            <Card title="System performance" headerAction={<Link className="workspace-text-link" to="/status">Full status <ArrowRight size={14} /></Link>}>
              {readiness.data?.checks.length ? (
                <ul className="workspace-status-list">
                  {readiness.data.checks.map((check) => (
                    <li key={check.name}>
                      <span className={`workspace-status-dot workspace-status-dot--${check.status}`} aria-hidden="true" />
                      <strong>{check.name}</strong>
                      <span>{check.status === "up" ? `${check.latencyMs?.toFixed(0) ?? "—"} ms` : "Unavailable"}</span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No readiness measurements" description="System latency and status will appear when the API returns live dependency probes." />}
            </Card>
          </div>

          <div className="grid grid--2">
            <Card title="Recent diagnostics" headerAction={<Link className="workspace-text-link" to="/diagnostics">View all <ArrowRight size={14} /></Link>}>
              {recentDiagnostics.length ? (
                <ul className="workspace-record-list">
                  {recentDiagnostics.map((item) => (
                    <li key={item.id}>
                      <div><strong>{item.faultClass ?? item.status}</strong><small>{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Time unavailable"}</small></div>
                      <span>{item.confidence == null ? item.status : `${(item.confidence * 100).toFixed(1)}% confidence`}</span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No diagnostic records yet" description="Run a vibration diagnostic to see results here." action={<Link className="btn btn--secondary" to="/diagnostics">Open diagnostics</Link>} />}
            </Card>
            <Card title="Recent maintenance cases" headerAction={<Link className="workspace-text-link" to="/maintenance">View history <ArrowRight size={14} /></Link>}>
              {recentCases.length ? (
                <ul className="workspace-record-list">
                  {recentCases.map((item) => (
                    <li key={item.id}>
                      <div><strong>{item.title}</strong><small>{item.occurredAt ? new Date(item.occurredAt).toLocaleDateString() : "Date not recorded"}</small></div>
                      <span>{item.status}</span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No maintenance cases recorded" description="Case history will appear here when the organization has maintenance records." />}
            </Card>
          </div>
          <Card title="Active investigations" headerAction={<Link className="workspace-text-link" to="/investigations">Open workspace <ArrowRight size={14} /></Link>}>
            {activeInvestigations.length ? (
              <ul className="workspace-record-list">
                {activeInvestigations.slice(0, 5).map((item) => (
                  <li key={item.id}>
                    <div><strong>{item.title}</strong><small>{item.summary ?? "Investigation in progress"}</small></div>
                    <span>{item.status.replaceAll("_", " ")}</span>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No active investigations" description="Investigations are created from a machine question and reviewed by an engineer." action={<Link className="btn btn--secondary" to="/investigations">Start an investigation</Link>} />}
          </Card>
          <p className="workspace-footnote"><FileText size={14} aria-hidden="true" /> Figures are calculated from live organization API responses. Condition counts use the latest 100 accessible diagnostic records; no sample production statistics are displayed.</p>
        </div>
      )}
    </ResponsiveContainer>
  );
}
