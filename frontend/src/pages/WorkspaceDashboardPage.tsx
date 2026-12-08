import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowRight, Check, FileCheck2, Lock, ShieldCheck, X } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer as ChartContainer, Tooltip, XAxis, YAxis } from "recharts";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, ResponsiveContainer, Skeleton } from "../components/ui";
import { useReadiness } from "../lib/health";
import {
  CaseSchema,
  DiagnosticSchema,
  DocumentSchema,
  InvestigationSchema,
  MachineSchema,
  getData,
} from "../lib/workspace";

const MachineListSchema = z.object({ items: z.array(MachineSchema), total: z.number() });
const DocumentListSchema = z.object({ items: z.array(DocumentSchema), total: z.number() });
const DiagnosticListSchema = z.array(DiagnosticSchema);
const InvestigationListSchema = z.object({ items: z.array(InvestigationSchema) });
const CaseListSchema = z.array(CaseSchema);

const INTRO_KEY = "maintiq-dashboard-intro";
const SERVICE_LABELS: Record<string, string> = {
  postgres: "PostgreSQL",
  redis: "Redis",
  qdrant: "Qdrant",
  intelligence: "Intelligence service",
};
const CONDITIONS = [
  { key: "Healthy", color: "var(--color-success)" },
  { key: "Review recommended", color: "var(--color-warning)" },
  { key: "Not assessed", color: "var(--color-border-strong)" },
] as const;

const rise = (n: number): CSSProperties => ({ "--i": n }) as CSSProperties;
const pretty = (value: string) => value.replaceAll("_", " ");

function readIntroHidden(): boolean {
  try {
    return localStorage.getItem(INTRO_KEY) === "hidden";
  } catch {
    return false;
  }
}

type Attention = { key: string; to: string; title: string; meta: string; badge: string; tone: "warning" | "info" };

export function WorkspaceDashboardPage() {
  const { activeOrganization, hasPermission } = useAuth();
  const orgId = activeOrganization?.organizationId;
  const [introHidden, setIntroHidden] = useState(readIntroHidden);

  const machines = useQuery({
    queryKey: ["workspace", "machines", "dashboard", orgId],
    queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal),
  });
  const documents = useQuery({
    queryKey: ["workspace", "documents", "dashboard", orgId],
    queryFn: ({ signal }) => getData("/documents?page=1&pageSize=100", DocumentListSchema, signal),
  });
  const diagnostics = useQuery({
    queryKey: ["workspace", "diagnostics", "dashboard", orgId],
    queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal),
  });
  const investigations = useQuery({
    queryKey: ["workspace", "investigations", "dashboard", orgId],
    queryFn: ({ signal }) => getData("/investigations?page=1&pageSize=100", InvestigationListSchema, signal),
  });
  const cases = useQuery({
    queryKey: ["workspace", "cases", "dashboard", orgId],
    queryFn: ({ signal }) => getData("/maintenance-cases", CaseListSchema, signal),
  });
  const readiness = useReadiness();

  const refresh = () =>
    void Promise.all([
      machines.refetch(),
      documents.refetch(),
      diagnostics.refetch(),
      investigations.refetch(),
      cases.refetch(),
      readiness.refetch(),
    ]);

  const isPending = machines.isPending || diagnostics.isPending || investigations.isPending || cases.isPending;
  const hasError = machines.isError || diagnostics.isError || investigations.isError || cases.isError;
  const dataReady = !isPending && !hasError;

  const machineItems = machines.data?.items ?? [];
  const investigationItems = investigations.data?.items ?? [];
  const machineById = useMemo(() => new Map(machineItems.map((machine) => [machine.id, machine])), [machineItems]);

  const latestByMachine = useMemo(() => {
    const map = new Map<string, z.infer<typeof DiagnosticSchema>>();
    for (const diagnostic of diagnostics.data ?? []) {
      if (!map.has(diagnostic.machineId)) map.set(diagnostic.machineId, diagnostic);
    }
    return map;
  }, [diagnostics.data]);

  const summary = useMemo(() => {
    const counts: Record<string, number> = { Healthy: 0, "Review recommended": 0, "Not assessed": 0 };
    for (const machine of machineItems) {
      const latest = latestByMachine.get(machine.id);
      const key = !latest || latest.status !== "COMPLETED" ? "Not assessed" : latest.faultClass === "healthy" ? "Healthy" : "Review recommended";
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [machineItems, latestByMachine]);

  const awaiting = investigationItems.filter((item) => item.status === "AWAITING_REVIEW");
  const approvedCount = investigationItems.filter((item) => item.status === "APPROVED" || item.status === "CLOSED").length;
  const openCases = (cases.data ?? []).filter((item) => item.status === "OPEN").length;

  const attention = useMemo<Attention[]>(() => {
    const reviews: Attention[] = awaiting.map((item) => ({
      key: `inv-${item.id}`,
      to: "/investigations",
      title: item.title,
      meta: `Updated ${item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : "recently"}`,
      badge: "Awaiting review",
      tone: "info",
    }));
    const flagged: Attention[] = machineItems.flatMap((machine) => {
      const latest = latestByMachine.get(machine.id);
      if (!latest || latest.status !== "COMPLETED" || !latest.faultClass || latest.faultClass === "healthy") return [];
      return [{
        key: `mach-${machine.id}`,
        to: `/machines/${machine.id}`,
        title: machine.name,
        meta: `${pretty(latest.faultClass)}${latest.confidence == null ? "" : ` · ${(latest.confidence * 100).toFixed(1)}% score`}`,
        badge: "Flagged",
        tone: "warning" as const,
      }];
    });
    return [...reviews, ...flagged].slice(0, 6);
  }, [awaiting, machineItems, latestByMachine]);

  const canRun = hasPermission("diagnostics:run");
  const canUploadDocs = hasPermission("documents:write");
  const value = (n: number | undefined) => (!dataReady || n === undefined ? "—" : String(n));

  const steps = [
    {
      number: 1,
      title: "Register machines",
      text: "Add each motor or bearing assembly you want to track.",
      figure: value(machines.data?.total),
      unit: "registered",
      done: (machines.data?.total ?? 0) > 0,
      to: "/machines",
      cta: "Open machines",
    },
    {
      number: 2,
      title: "Upload manuals",
      text: "Add service manuals and procedures so answers can cite them.",
      figure: documents.data ? String(documents.data.total) : "—",
      unit: "documents indexed",
      done: (documents.data?.total ?? 0) > 0,
      to: "/knowledge",
      cta: "Open knowledge",
    },
    {
      number: 3,
      title: "Run a diagnostic",
      text: "Upload one second of vibration data and get a scored fault class.",
      figure: value(diagnostics.data?.length),
      unit: "runs saved",
      done: (diagnostics.data?.length ?? 0) > 0,
      to: "/diagnostics",
      cta: "Open diagnostics",
    },
    {
      number: 4,
      title: "Investigate",
      text: "Ask a question. Diagnostics, manuals and past repairs are gathered with citations.",
      figure: value(investigations.data?.items.length),
      unit: "started",
      done: investigationItems.length > 0,
      to: "/investigations",
      cta: "Open investigations",
    },
    {
      number: 5,
      title: "Review and close",
      text: "An engineer approves or corrects the findings and records the repair.",
      figure: value(investigations.data ? awaiting.length : undefined),
      unit: "awaiting review",
      done: approvedCount > 0,
      to: "/investigations",
      cta: "Review findings",
    },
  ];
  const nextIndex = steps.findIndex((step) => !step.done);

  const hideIntro = (hidden: boolean) => {
    setIntroHidden(hidden);
    try {
      localStorage.setItem(INTRO_KEY, hidden ? "hidden" : "shown");
    } catch {
      /* storage unavailable: the choice still applies for this visit */
    }
  };

  const recentDiagnostics = diagnostics.data?.slice(0, 5) ?? [];
  const recentCases = cases.data?.slice(0, 5) ?? [];
  const organizationName = activeOrganization?.organizationName ?? "your organization";

  return (
    <ResponsiveContainer size="wide">
      <PageHeader
        eyebrow={activeOrganization?.organizationName ?? "Workspace"}
        title="Overview"
        description="Where your machines, diagnostics and investigations stand today."
        actions={<Button variant="secondary" leadingIcon={<Activity size={16} aria-hidden="true" />} onClick={refresh}>Refresh data</Button>}
      />

      <div className="dash">
        {introHidden ? (
          <div className="dash-intro-collapsed dash-rise" style={rise(0)}>
            <span>New here? See what MaintIQ does and how the steps fit together.</span>
            <Button size="sm" variant="secondary" onClick={() => hideIntro(false)}>Show intro</Button>
          </div>
        ) : (
          <section className="dash-intro dash-rise" style={rise(0)} aria-labelledby="dash-intro-title">
            <div>
              <div className="dash-intro__head">
                <span className="dash-intro__eyebrow">What MaintIQ does</span>
                <Button size="sm" variant="ghost" leadingIcon={<X size={14} aria-hidden="true" />} onClick={() => hideIntro(true)}>Hide intro</Button>
              </div>
              <h2 id="dash-intro-title" className="dash-intro__title">
                Find out why a motor or bearing is failing, and see the manual page behind the answer
              </h2>
              <p className="dash-intro__text">
                MaintIQ scores a vibration recording with a trained fault model, searches your own manuals and past repairs for matching evidence,
                and drafts an investigation that cites every source. An engineer reviews it before anything is acted on.
              </p>
              <p className="dash-intro__meta">Built for maintenance engineers and reliability teams working with electric motors and rolling element bearings</p>
              <div className="dash-intro__actions">
                {canRun ? (
                  <Link to="/diagnostics" className="btn btn--primary">Run a diagnostic</Link>
                ) : (
                  <Link to="/machines" className="btn btn--primary">Browse machines</Link>
                )}
                <Link to="/knowledge" className="btn btn--secondary">{canUploadDocs ? "Upload a manual" : "Open knowledge explorer"}</Link>
              </div>
            </div>
            <ul className="dash-rules" aria-label="Ground rules">
              <li>
                <span className="dash-rules__icon"><ShieldCheck size={16} aria-hidden="true" /></span>
                <div><strong>Advisory only</strong><p>MaintIQ never starts, stops or adjusts equipment. People make every maintenance decision.</p></div>
              </li>
              <li>
                <span className="dash-rules__icon"><FileCheck2 size={16} aria-hidden="true" /></span>
                <div><strong>Cited or withheld</strong><p>Claims drawn from manuals carry a source citation. When evidence is thin, the answer says so.</p></div>
              </li>
              <li>
                <span className="dash-rules__icon"><Lock size={16} aria-hidden="true" /></span>
                <div><strong>Your organization only</strong><p>Machines, documents and history are visible only inside {organizationName}.</p></div>
              </li>
            </ul>
          </section>
        )}

        <section aria-labelledby="dash-steps-title" className="dash-rise" style={rise(1)}>
          <div className="dash-section-head">
            <h2 id="dash-steps-title" className="dash-section-title">How it works, and where you are</h2>
            <span className="dash-section-sub">Each step fills in from your live records</span>
          </div>
          <ol className="dash-steps">
            {steps.map((step, i) => {
              const state = step.done ? "Complete" : i === nextIndex ? "Start here" : "Not started";
              return (
                <li key={step.title} className={`dash-step${step.done ? " is-done" : ""}${i === nextIndex ? " is-next" : ""}`}>
                  <div className="dash-step__top">
                    <span className="dash-step__node" aria-hidden="true">{step.done ? <Check size={14} /> : step.number}</span>
                    <span className="dash-step__state">{state}</span>
                  </div>
                  <h3 className="dash-step__title">{step.title}</h3>
                  <p className="dash-step__text">{step.text}</p>
                  <p className="dash-step__figure"><strong>{step.figure}</strong><span>{step.unit}</span></p>
                  <Link className="dash-step__link" to={step.to}>
                    {step.cta}
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>

        {isPending ? (
          <div className="dash-row dash-row--main" aria-busy="true" aria-label="Loading workspace data">
            <Skeleton height="20rem" />
            <Skeleton height="20rem" />
          </div>
        ) : hasError ? (
          <Card>
            <ErrorState
              title="Workspace data unavailable"
              description="Some records could not be loaded. Check your connection and permissions, then retry."
              action={<Button variant="secondary" onClick={refresh}>Retry</Button>}
            />
          </Card>
        ) : (
          <>
            <div className="dash-row dash-row--main dash-rise" style={rise(2)}>
              <Card title="Machine condition">
                {machineItems.length ? (
                  <div className="stack">
                    <div className="workspace-chart">
                      <ChartContainer width="100%" height="100%">
                        <BarChart
                          layout="vertical"
                          data={CONDITIONS.map((c) => ({ condition: c.key, count: summary[c.key] ?? 0, color: c.color }))}
                          margin={{ top: 4, right: 16, bottom: 4, left: 8 }}
                        >
                          <CartesianGrid stroke="var(--color-border)" horizontal={false} />
                          <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                          <YAxis type="category" dataKey="condition" width={136} tick={{ fill: "var(--color-text-muted)", fontSize: 12 }} />
                          <Tooltip
                            cursor={{ fill: "var(--color-bg)" }}
                            contentStyle={{ background: "var(--color-surface)", border: "1px solid var(--color-border-strong)", borderRadius: 8 }}
                          />
                          <Bar dataKey="count" name="Machines" radius={[0, 4, 4, 0]}>
                            {CONDITIONS.map((c) => <Cell key={c.key} fill={c.color} />)}
                          </Bar>
                        </BarChart>
                      </ChartContainer>
                    </div>
                    <ul className="dash-legend">
                      {CONDITIONS.map((c) => (
                        <li key={c.key}>
                          <span className="dash-legend__dot" style={{ background: c.color }} aria-hidden="true" />
                          {c.key}
                          <strong>{summary[c.key] ?? 0}</strong>
                        </li>
                      ))}
                    </ul>
                    <p className="workspace-muted">Based on each machine&rsquo;s latest completed diagnostic. A flagged machine needs an engineer&rsquo;s look, it is not a confirmed fault.</p>
                  </div>
                ) : (
                  <EmptyState
                    title="No machines registered"
                    description="Register a motor or bearing assembly to start tracking its condition."
                    action={<Link className="btn btn--secondary" to="/machines">Open machines</Link>}
                  />
                )}
              </Card>

              <Card title="Needs attention">
                {attention.length ? (
                  <ul className="dash-list">
                    {attention.map((item) => (
                      <li key={item.key}>
                        <Link to={item.to} className="dash-list__row">
                          <span className="dash-list__main"><strong>{item.title}</strong><small>{item.meta}</small></span>
                          <Badge tone={item.tone}>{item.badge}</Badge>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    icon={<Check size={32} aria-hidden="true" />}
                    title="Nothing needs attention"
                    description="Investigations waiting for review and machines with a flagged diagnostic will appear here."
                  />
                )}
              </Card>
            </div>

            <div className="dash-row dash-row--triple dash-rise" style={rise(3)}>
              <Card title="Recent diagnostics" headerAction={<Link className="workspace-text-link" to="/diagnostics">View all <ArrowRight size={14} aria-hidden="true" /></Link>}>
                {recentDiagnostics.length ? (
                  <ul className="dash-list">
                    {recentDiagnostics.map((item) => (
                      <li key={item.id}>
                        <Link to={`/machines/${item.machineId}`} className="dash-list__row">
                          <span className="dash-list__main">
                            <strong>{item.faultClass ? pretty(item.faultClass) : item.status}</strong>
                            <small>{machineById.get(item.machineId)?.name ?? "Unknown machine"} · {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "Date unavailable"}</small>
                          </span>
                          <span className="dash-list__meta">{item.confidence == null ? item.status : `${(item.confidence * 100).toFixed(1)}%`}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState title="No diagnostics yet" description="Run a vibration diagnostic to see results here." action={<Link className="btn btn--secondary" to="/diagnostics">Open diagnostics</Link>} />
                )}
              </Card>

              <Card title="Recent maintenance cases" headerAction={<Link className="workspace-text-link" to="/maintenance">View history <ArrowRight size={14} aria-hidden="true" /></Link>}>
                {recentCases.length ? (
                  <ul className="dash-list">
                    {recentCases.map((item) => (
                      <li key={item.id}>
                        <Link to="/maintenance" className="dash-list__row">
                          <span className="dash-list__main">
                            <strong>{item.title}</strong>
                            <small>{machineById.get(item.machineId)?.name ?? "Unknown machine"} · {item.occurredAt ? new Date(item.occurredAt).toLocaleDateString() : "Date not recorded"}</small>
                          </span>
                          <span className="dash-list__meta">{item.status}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState title="No cases recorded" description="Repair outcomes you record are used as context in future investigations." />
                )}
                {openCases ? <p className="workspace-muted dash-card-note">{openCases} open {openCases === 1 ? "case" : "cases"}</p> : null}
              </Card>

              <Card title="Service readiness" headerAction={<Link className="workspace-text-link" to="/status">Full status <ArrowRight size={14} aria-hidden="true" /></Link>}>
                {readiness.isPending ? (
                  <Skeleton height="9rem" />
                ) : readiness.data?.checks.length ? (
                  <ul className="workspace-status-list">
                    {readiness.data.checks.map((check) => (
                      <li key={check.name}>
                        <span className={`workspace-status-dot workspace-status-dot--${check.status}`} aria-hidden="true" />
                        <strong>{SERVICE_LABELS[check.name] ?? check.name}</strong>
                        <span>{check.status === "up" ? `${check.latencyMs?.toFixed(0) ?? "—"} ms` : "Unavailable"}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState title="No readiness data" description="Live dependency checks appear when the API can reach its services." />
                )}
              </Card>
            </div>
          </>
        )}

        <p className="workspace-footnote">
          <FileCheck2 size={14} aria-hidden="true" />
          Figures come from live organization records. Condition counts use the latest 100 accessible diagnostics. No sample statistics are shown.
        </p>
      </div>
    </ResponsiveContainer>
  );
}