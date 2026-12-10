import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Boxes, CalendarClock, ClipboardList, Gauge, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { MechHeader, MechPanel, MechRow, MechStats, MechTabs, MechTiles } from "../components/engineer/Mech";
import { Badge, Button, ErrorState, ResponsiveContainer, Skeleton } from "../components/ui";
import { assetProfile } from "../lib/admin";
import { buildPriority, documentMachineId, prettyFault, confidenceLabel, workingMachines } from "../lib/engineer";
import {
  CaseSchema,
  DiagnosticSchema,
  DocumentSchema,
  InvestigationSchema,
  MachineSchema,
  getData,
} from "../lib/workspace";

const MachineListSchema = z.object({ items: z.array(MachineSchema) });
const DocumentListSchema = z.object({ items: z.array(DocumentSchema) });
const DiagnosticListSchema = z.array(DiagnosticSchema);
const InvestigationListSchema = z.object({ items: z.array(InvestigationSchema) });
const CaseListSchema = z.array(CaseSchema);

const QUEUE_TABS = [
  { key: "all", label: "All" },
  { key: "overdue", label: "Overdue" },
  { key: "alert", label: "Alerts" },
  { key: "scheduled", label: "Scheduled" },
] as const;

export function EngineerHome() {
  const { activeOrganization, user } = useAuth();
  const orgId = activeOrganization?.organizationId;
  const machines = useQuery({
    queryKey: ["workspace", "machines", orgId],
    queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal),
  });
  const documents = useQuery({
    queryKey: ["workspace", "documents", orgId],
    queryFn: ({ signal }) => getData("/documents?page=1&pageSize=100", DocumentListSchema, signal),
  });
  const diagnostics = useQuery({
    queryKey: ["workspace", "diagnostics", orgId],
    queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal),
  });
  const investigations = useQuery({
    queryKey: ["workspace", "investigations", orgId],
    queryFn: ({ signal }) => getData("/investigations?page=1&pageSize=100", InvestigationListSchema, signal),
  });
  const cases = useQuery({
    queryKey: ["workspace", "cases", orgId],
    queryFn: ({ signal }) => getData("/maintenance-cases", CaseListSchema, signal),
  });

  const pending = machines.isPending || diagnostics.isPending || investigations.isPending || cases.isPending;
  const failed = machines.isError || diagnostics.isError || investigations.isError || cases.isError;
  const refresh = () => void Promise.all([machines.refetch(), documents.refetch(), diagnostics.refetch(), investigations.refetch(), cases.refetch()]);

  const scope = useMemo(
    () => workingMachines(machines.data?.items ?? [], user?.id),
    [machines.data?.items, user?.id],
  );
  const machineIds = useMemo(() => new Set(scope.machines.map((machine) => machine.id)), [scope.machines]);
  const scopedDiagnostics = useMemo(
    () => (diagnostics.data ?? []).filter((item) => machineIds.has(item.machineId)),
    [diagnostics.data, machineIds],
  );
  const scopedCases = useMemo(
    () => (cases.data ?? []).filter((item) => machineIds.has(item.machineId)),
    [cases.data, machineIds],
  );
  const scopedInvestigations = useMemo(
    () => (investigations.data?.items ?? []).filter((item) => machineIds.has(item.machineId)),
    [investigations.data?.items, machineIds],
  );
  const priority = useMemo(
    () => buildPriority({
      machines: scope.machines,
      diagnostics: scopedDiagnostics,
      cases: scopedCases,
      investigations: scopedInvestigations,
    }),
    [scope.machines, scopedDiagnostics, scopedCases, scopedInvestigations],
  );
  const machineById = useMemo(() => new Map(scope.machines.map((machine) => [machine.id, machine])), [scope.machines]);
  const latestByMachine = useMemo(() => {
    const map = new Map<string, (typeof scopedDiagnostics)[number]>();
    for (const item of scopedDiagnostics) if (!map.has(item.machineId)) map.set(item.machineId, item);
    return map;
  }, [scopedDiagnostics]);
  const recentInvestigations = [...scopedInvestigations]
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
    .slice(0, 4);
  const recentDocuments = [...(documents.data?.items ?? [])]
    .filter((doc) => {
      const machineId = documentMachineId(doc);
      return !machineId || machineIds.has(machineId);
    })
    .sort((a, b) => (b.updatedAt ?? b.createdAt ?? "").localeCompare(a.updatedAt ?? a.createdAt ?? ""))
    .slice(0, 4);

  const [queueTab, setQueueTab] = useState<string>("all");
  const [railTab, setRailTab] = useState<string>("investigations");
  const [selectedId, setSelectedId] = useState("");

  const openOrders = scopedCases.filter((item) => item.status === "OPEN");
  const overdueOrders = priority.overdue.filter((item) => item.id.startsWith("wo-"));
  const assessed = scope.machines.filter((machine) => latestByMachine.has(machine.id));
  const flagged = assessed
    .map((machine) => latestByMachine.get(machine.id))
    .filter((item) => item?.faultClass && item.faultClass !== "healthy");
  const confidences = flagged
    .map((item) => item?.confidence)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  const confidenceNote = confidences.length
    ? `Model confidence ${(Math.min(...confidences) * 100).toFixed(0)}% – ${(Math.max(...confidences) * 100).toFixed(0)}%`
    : "No model scores on record";

  const visibleQueue = priority.queue.filter((item) => queueTab === "all" || item.group === queueTab);
  const activeItem = visibleQueue.find((item) => item.id === selectedId) ?? visibleQueue[0] ?? null;
  const activeMachine = activeItem?.machineId ? machineById.get(activeItem.machineId) : undefined;
  const activeDiagnostic = activeMachine ? latestByMachine.get(activeMachine.id) : undefined;
  const tabCount = (key: string) => priority.queue.filter((item) => key === "all" || item.group === key).length;

  return (
    <ResponsiveContainer size="wide">
      <MechHeader
        eyebrow="Maintenance engineer"
        meta={`Plant scope: ${scope.machines.length} accessible assets`}
        title="Maintenance workspace"
        description="Triage overdue work orders and high-confidence vibration alerts in one queue."
        actions={
          <>
            <Link className="btn btn--secondary" to="/assistant">Ask assistant</Link>
            <Link className="btn btn--secondary" to="/diagnostics">Run diagnostics</Link>
            <Link className="btn btn--primary" to="/work-orders">Open work orders</Link>
          </>
        }
      />
      <div className="mech-board">
        {failed ? (
          <section className="mech-panel">
            <div className="mech-panel__body">
              <ErrorState title="Workspace unavailable" description="Machines, diagnostics or work orders could not be loaded." action={<Button variant="secondary" onClick={refresh}>Retry</Button>} />
            </div>
          </section>
        ) : pending ? (
          <div className="mech-split" aria-busy="true">
            <Skeleton height="22rem" />
            <Skeleton height="22rem" />
          </div>
        ) : (
          <>
            <p className="workspace-muted">
              {scope.assigned
                ? "Showing machines assigned to you and the work on those machines."
                : "No machines list you as the responsible engineer, so this workspace includes every machine you can access."}
            </p>

            <MechStats
              items={[
                {
                  label: "Assigned machines",
                  value: scope.machines.length,
                  icon: <Boxes size={16} aria-hidden="true" />,
                  note: `${flagged.length} need attention · ${scope.machines.length - assessed.length} not assessed`,
                },
                {
                  label: "Open work orders",
                  value: openOrders.length,
                  icon: <ClipboardList size={16} aria-hidden="true" />,
                  note: `${overdueOrders.length} overdue · ${openOrders.length - overdueOrders.length} within limit`,
                },
                {
                  label: "Priority alerts",
                  value: priority.alerts.length,
                  icon: <TriangleAlert size={16} aria-hidden="true" />,
                  note: confidenceNote,
                },
                {
                  label: "Upcoming inspections",
                  value: priority.inspections.length,
                  icon: <CalendarClock size={16} aria-hidden="true" />,
                  note: `${priority.overdue.length} past due · ${assessed.length} assessed`,
                },
              ]}
            />

            <div className="mech-split">
              <MechPanel
                title="Priority action queue"
                subtitle="Deduplicated tasks ranked by urgency and asset criticality. Select an item to inspect."
                actions={
                  <MechTabs
                    label="Filter the priority queue"
                    value={queueTab}
                    onChange={(key) => setQueueTab(key)}
                    items={QUEUE_TABS.map((tab) => ({ key: tab.key, label: tab.label, count: tabCount(tab.key) }))}
                  />
                }
              >
                {visibleQueue.length ? (
                  <div className="mech-rows mech-queue">
                    {visibleQueue.map((item) => {
                      const machine = item.machineId ? machineById.get(item.machineId) : undefined;
                      return (
                        <MechRow
                          key={item.id}
                          active={activeItem?.id === item.id}
                          onClick={() => setSelectedId(item.id)}
                          title={item.title}
                          id={machine?.externalId ?? undefined}
                          meta={item.detail}
                          status={<Badge tone={item.tone}>{item.badge}</Badge>}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <p className="mech-empty-line">
                    Nothing in this bucket. New alerts, overdue work and due inspections rank themselves here.
                  </p>
                )}
              </MechPanel>

              <div className="mech-rail">
                <article className="mech-rail-card">
                  <div className="mech-rail-card__head">
                    <div className="mech-subhead">
                      <span className="mech-rail-label">Quick inspect</span>
                      <h2 className="mech-rail-title">{activeMachine?.name ?? activeItem?.title ?? "No task selected"}</h2>
                      <p className="mech-rail-sub">
                        {activeMachine
                          ? [activeMachine.model, activeMachine.location ?? assetProfile(activeMachine).productionLine].filter(Boolean).join(" · ")
                          : "Select a queue item to see its machine."}
                      </p>
                    </div>
                    {activeItem ? <Badge tone={activeItem.tone}>{activeItem.badge}</Badge> : null}
                  </div>

                  {activeMachine ? (
                    <>
                      <MechTiles
                        items={[
                          { label: "Plant ID", value: activeMachine.externalId ?? "Not recorded" },
                          { label: "Criticality", value: `${activeMachine.criticality ?? "—"}/5` },
                          { label: "Latest class", value: activeDiagnostic ? prettyFault(activeDiagnostic.faultClass) : "Not assessed" },
                          { label: "Confidence", value: activeDiagnostic ? confidenceLabel(activeDiagnostic.confidence) : "—" },
                        ]}
                      />
                      <div className="mech-note">
                        {activeItem?.detail ?? "This machine has no open task."}
                        <br />
                        <strong>Model output is not a confirmed fault until verified.</strong>
                      </div>
                      <div className="mech-rail-actions">
                        <Link className="btn btn--primary" to={activeItem?.href ?? "/work-orders"}>Open task</Link>
                        <Link className="btn btn--secondary" to={`/diagnostics?machine=${activeMachine.id}`}>Diagnose</Link>
                      </div>
                    </>
                  ) : (
                    <p className="workspace-muted">Alerts, overdue work and due inspections appear here with machine context.</p>
                  )}
                </article>

                <MechPanel
                  title="Follow-up"
                  subtitle="Investigations and document revisions for these machines."
                  actions={
                    <MechTabs
                      label="Filter follow-up records"
                      value={railTab}
                      onChange={setRailTab}
                      items={[
                        { key: "investigations", label: "Investigations", count: recentInvestigations.length },
                        { key: "documents", label: "Docs", count: recentDocuments.length },
                      ]}
                    />
                  }
                >
                  {railTab === "investigations" ? (
                    recentInvestigations.length ? (
                      <div className="mech-rows">
                        {recentInvestigations.map((item) => (
                          <Link key={item.id} to="/investigations" className="mech-row">
                            <span>
                              <span className="mech-row__title">{item.title}</span>
                              <span className="mech-row__meta">
                                {machineById.get(item.machineId)?.name ?? "Machine"} · {item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : "Time unavailable"}
                              </span>
                            </span>
                            <Badge tone={item.status === "APPROVED" ? "success" : "warning"}>{item.status.replaceAll("_", " ")}</Badge>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="workspace-muted">Investigations you run will stay listed here.</p>
                    )
                  ) : documents.isPending ? (
                    <Skeleton height="6rem" />
                  ) : recentDocuments.length ? (
                    <div className="mech-rows">
                      {recentDocuments.map((doc) => (
                        <Link key={doc.id} to={`/knowledge?document=${doc.id}`} className="mech-row">
                          <span>
                            <span className="mech-row__title">{doc.title}</span>
                            <span className="mech-row__meta">
                              {doc.documentType} · {doc.updatedAt ? new Date(doc.updatedAt).toLocaleDateString() : "Date unavailable"}
                            </span>
                          </span>
                          <Badge tone="neutral">Rev {doc.version}</Badge>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="workspace-muted">Indexed manuals and procedures will appear here after they are uploaded.</p>
                  )}
                </MechPanel>
              </div>
            </div>

            <div className="mech-split mech-split--even">
              <MechPanel
                title="Open work orders"
                subtitle="Field work on your machines."
                actions={<Link className="workspace-text-link" to="/work-orders">All orders <ArrowRight size={14} aria-hidden="true" /></Link>}
              >
                {priority.openOrders.length ? (
                  <div className="mech-rows mech-open-orders">
                    {priority.openOrders.slice(0, 4).map((item) => (
                      <Link key={item.id} to={item.href} className="mech-row">
                        <span>
                          <span className="mech-row__title">{item.title}</span>
                          <span className="mech-row__meta">{item.detail}</span>
                        </span>
                        <Badge tone={item.tone}>{item.badge}</Badge>
                      </Link>
                    ))}
                  </div>
                ) : <p className="workspace-muted">No open work orders on these machines.</p>}
              </MechPanel>

              <MechPanel
                title="Upcoming inspections"
                subtitle="Machines whose last diagnostic is coming due."
                actions={<Link className="workspace-text-link" to="/diagnostics">Diagnostics <ArrowRight size={14} aria-hidden="true" /></Link>}
              >
                {priority.inspections.length ? (
                  <div className="mech-rows">
                    {priority.inspections.map((item) => (
                      <Link key={item.id} to={item.href} className="mech-row">
                        <span>
                          <span className="mech-row__title">{item.title}</span>
                          <span className="mech-row__meta">{item.detail}</span>
                        </span>
                        <Badge tone={item.tone}>{item.badge}</Badge>
                      </Link>
                    ))}
                  </div>
                ) : <p className="workspace-muted">No inspections are coming due from the diagnostic dates on record.</p>}
              </MechPanel>
            </div>

            {scopedDiagnostics[0] ? (
              <p className="workspace-footnote">
                <Gauge size={14} aria-hidden="true" />
                Latest model class on record: {prettyFault(scopedDiagnostics[0].faultClass)} at {confidenceLabel(scopedDiagnostics[0].confidence)} model confidence. That score is not a confirmed fault.
              </p>
            ) : null}
          </>
        )}
      </div>
    </ResponsiveContainer>
  );
}
