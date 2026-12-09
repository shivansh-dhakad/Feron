import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { TaskLinks } from "../components/engineer/EngineerPanels";
import { Badge, Button, Card, ErrorState, PageHeader, ResponsiveContainer, Skeleton } from "../components/ui";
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

  const counts = {
    machines: scope.machines.length,
    orders: scopedCases.filter((item) => item.status === "OPEN").length,
    alerts: priority.alerts.length,
    overdue: priority.overdue.length,
  };

  return (
    <ResponsiveContainer size="wide">
      <PageHeader
        eyebrow="Maintenance engineer"
        title="Intelligent maintenance workspace"
        description="Your machines, open work and the tasks that should happen first. Ranking uses urgency and machine criticality."
        actions={
          <div className="row">
            <Link className="btn btn--primary" to="/work-orders">Open work orders</Link>
            <Link className="btn btn--secondary" to="/diagnostics">Run diagnostics</Link>
            <Link className="btn btn--secondary" to="/assistant">Ask the assistant</Link>
          </div>
        }
      />
      <div className="eng-board">
        <p className="workspace-muted">
          {scope.assigned
            ? "Showing machines assigned to you and the work on those machines."
            : "No machines list you as the responsible engineer, so this workspace includes every machine you can access."}
        </p>
        {failed ? (
          <Card>
            <ErrorState title="Workspace unavailable" description="Machines, diagnostics or work orders could not be loaded." action={<Button variant="secondary" onClick={refresh}>Retry</Button>} />
          </Card>
        ) : pending ? (
          <div className="eng-split" aria-busy="true">
            <Skeleton height="18rem" />
            <Skeleton height="18rem" />
          </div>
        ) : (
          <>
            <div className="workspace-summary-tiles">
              <div className="workspace-summary-tile"><strong>{counts.machines}</strong><span>Assigned machines</span></div>
              <div className="workspace-summary-tile"><strong>{counts.orders}</strong><span>Open work orders</span></div>
              <div className="workspace-summary-tile"><strong>{counts.alerts}</strong><span>Priority alerts</span></div>
              <div className="workspace-summary-tile"><strong>{counts.overdue}</strong><span>Overdue tasks</span></div>
            </div>
            <div className="eng-split">
              <Card title="Do these first" headerAction={<Badge tone="warning">By urgency</Badge>}>
                <TaskLinks items={priority.queue} empty="Nothing is waiting. New alerts, overdue work and due inspections will rank themselves here." />
              </Card>
              <div className="eng-stack">
                <Card title="My machines" headerAction={<Link className="workspace-text-link" to="/machines">All machines <ArrowRight size={14} aria-hidden="true" /></Link>}>
                  {scope.machines.length ? (
                    <div className="eng-list">
                      {scope.machines.slice(0, 4).map((machine) => {
                        const profile = assetProfile(machine);
                        return (
                          <Link key={machine.id} to={`/machines/${machine.id}`} className="workspace-select-card">
                            <span>
                              <strong>{machine.name}</strong>
                              <small>{machine.location ?? profile.productionLine ?? "Location not recorded"} · criticality {machine.criticality ?? "—"}/5</small>
                            </span>
                            <Badge tone="neutral">{machine.category.replaceAll("_", " ").toLowerCase()}</Badge>
                          </Link>
                        );
                      })}
                    </div>
                  ) : <p className="workspace-muted">No machines are available in this organization.</p>}
                </Card>
                <Card title="My open work orders" headerAction={<Link className="workspace-text-link" to="/work-orders">Open orders <ArrowRight size={14} aria-hidden="true" /></Link>}>
                  <TaskLinks items={priority.openOrders.slice(0, 4)} empty="No open work orders on these machines." />
                </Card>
              </div>
            </div>
            <div className="eng-trio">
              <Card title="Priority alerts">
                <TaskLinks items={priority.alerts} empty="No flagged machines or investigations waiting for review." />
              </Card>
              <Card title="Upcoming inspections">
                <TaskLinks items={priority.inspections} empty="No inspections are coming due from the diagnostic dates on record." />
              </Card>
              <Card title="Overdue tasks">
                <TaskLinks items={priority.overdue} empty="No overdue work orders or inspections." />
              </Card>
            </div>
            <div className="eng-split eng-split--even">
              <Card title="Recent investigations" headerAction={<Link className="workspace-text-link" to="/investigations">Investigation workspace <ArrowRight size={14} aria-hidden="true" /></Link>}>
                {recentInvestigations.length ? (
                  <div className="eng-list">
                    {recentInvestigations.map((item) => (
                      <Link key={item.id} to="/investigations" className="workspace-select-card">
                        <span>
                          <strong>{item.title}</strong>
                          <small>{machineById.get(item.machineId)?.name ?? "Machine"} · {item.updatedAt ? new Date(item.updatedAt).toLocaleString() : "Time unavailable"}</small>
                        </span>
                        <Badge tone={item.status === "APPROVED" ? "success" : "warning"}>{item.status.replaceAll("_", " ")}</Badge>
                      </Link>
                    ))}
                  </div>
                ) : <p className="workspace-muted">Investigations you run will stay listed here.</p>}
              </Card>
              <Card title="Recently updated documents" headerAction={<Link className="workspace-text-link" to="/knowledge">Knowledge explorer <ArrowRight size={14} aria-hidden="true" /></Link>}>
                {documents.isPending ? <Skeleton height="8rem" /> : recentDocuments.length ? (
                  <div className="eng-list">
                    {recentDocuments.map((doc) => (
                      <Link key={doc.id} to={`/knowledge?document=${doc.id}`} className="workspace-select-card">
                        <span>
                          <strong>{doc.title}</strong>
                          <small>{doc.documentType} · {doc.updatedAt ? new Date(doc.updatedAt).toLocaleDateString() : "Date unavailable"}</small>
                        </span>
                        <Badge tone="neutral">Rev {doc.version}</Badge>
                      </Link>
                    ))}
                  </div>
                ) : <p className="workspace-muted">Indexed manuals and procedures will appear here after they are uploaded.</p>}
              </Card>
            </div>
            {scopedDiagnostics[0] ? (
              <p className="workspace-footnote">
                Latest model class on record: {prettyFault(scopedDiagnostics[0].faultClass)} at {confidenceLabel(scopedDiagnostics[0].confidence)} model confidence. That score is not a confirmed fault.
              </p>
            ) : null}
          </>
        )}
      </div>
    </ResponsiveContainer>
  );
}
