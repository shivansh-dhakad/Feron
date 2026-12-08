import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Plus, Wrench } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingIndicator, PageHeader, ResponsiveContainer, Select } from "../components/ui";
import { ApiClientError, apiMutate } from "../lib/api";
import { CaseSchema, DiagnosticSchema, MachineSchema, getData } from "../lib/workspace";

const CaseListSchema = z.array(CaseSchema);
const MachineListSchema = z.object({ items: z.array(MachineSchema) });
const DiagnosticListSchema = z.array(DiagnosticSchema);
const CaseResponseSchema = z.object({ success: z.literal(true), data: CaseSchema }).passthrough();

export function MaintenanceHistoryPage() {
  const { activeOrganization, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canWrite = hasPermission("machines:write");
  const isAdmin = activeOrganization?.role === "ADMIN";
  const casesQuery = useQuery({ queryKey: ["workspace", "cases", activeOrganization?.organizationId], queryFn: ({ signal }) => getData("/maintenance-cases", CaseListSchema, signal) });
  const machinesQuery = useQuery({ queryKey: ["workspace", "machines", activeOrganization?.organizationId], queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal) });
  const diagnosticsQuery = useQuery({ queryKey: ["workspace", "diagnostics", activeOrganization?.organizationId], queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal) });
  const [machineId, setMachineId] = useState("");
  const [statusTab, setStatusTab] = useState<"ALL" | "NEW" | "OPEN" | "RESOLVED">("ALL");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const machineById = useMemo(() => new Map((machinesQuery.data?.items ?? []).map((machine) => [machine.id, machine])), [machinesQuery.data?.items]);
  const diagnosticById = useMemo(() => new Map((diagnosticsQuery.data ?? []).map((item) => [item.id, item])), [diagnosticsQuery.data]);
  const categoryCases = useMemo(() => casesQuery.data?.map((maintenanceCase) => ({
    maintenanceCase,
    category: machineById.get(maintenanceCase.machineId)?.category ?? "Unknown",
    diagnosis: maintenanceCase.diagnosticId ? diagnosticById.get(maintenanceCase.diagnosticId)?.faultClass : null,
  })) ?? [], [casesQuery.data, machineById, diagnosticById]);

  const tabCases = useMemo(() => {
    const now = Date.now();
    return categoryCases.filter(({ maintenanceCase }) => {
      if (statusTab === "ALL") return true;
      if (statusTab === "OPEN") return maintenanceCase.status === "OPEN";
      if (statusTab === "RESOLVED") return maintenanceCase.status === "RESOLVED" || maintenanceCase.status === "CLOSED";
      if (statusTab === "NEW") {
        const created = new Date(maintenanceCase.createdAt ?? maintenanceCase.occurredAt ?? "").getTime();
        return Number.isFinite(created) && now - created < 7 * 24 * 60 * 60 * 1000;
      }
      return true;
    });
  }, [categoryCases, statusTab]);

  async function createCase(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!machineId) {
      setError("Select the machine associated with this incident.");
      return;
    }
    setSaving(true);
    try {
      await apiMutate("POST", "/maintenance-cases", {
        schema: CaseResponseSchema,
        body: { machineId, title: title.trim(), description: description.trim() || null, resolution: resolution.trim() || null, status: resolution.trim() ? "RESOLVED" : "OPEN", occurredAt: new Date().toISOString() },
      });
      setTitle("");
      setDescription("");
      setResolution("");
      setNotice("Maintenance case recorded.");
      await queryClient.invalidateQueries({ queryKey: ["workspace", "cases"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "The maintenance case could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const isPending = casesQuery.isPending || machinesQuery.isPending || diagnosticsQuery.isPending;
  const hasError = casesQuery.isError || machinesQuery.isError || diagnosticsQuery.isError;

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Reliability records" title="Maintenance history" description="Review incidents, recorded diagnoses, repair notes, and outcomes across the organization." />
      <div className="stack">
        {notice ? <p className="workspace-success" role="status">{notice}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}
        {isAdmin ? <Card title="Incident recording"><p className="workspace-muted">Incidents are recorded automatically from diagnostics and monitoring. Administrators review and resolve them here.</p></Card> : null}
        {canWrite && !isAdmin ? <Card title="Record an incident" headerAction={<Plus size={18} aria-hidden="true" />}>
          <form className="stack" onSubmit={(event) => void createCase(event)}>
            <div className="workspace-form-grid">
              <Select label="Machine" placeholder="Select a machine" value={machineId} options={machinesQuery.data?.items.map((machine) => ({ value: machine.id, label: machine.name })) ?? []} onChange={(event) => setMachineId(event.target.value)} />
              <Input label="Incident title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={240} required />
            </div>
            <label className="field"><span className="field__label">Incident details</span><textarea className="control workspace-textarea" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={20_000} /></label>
            <label className="field"><span className="field__label">Confirmed repair action or outcome</span><textarea className="control workspace-textarea" value={resolution} onChange={(event) => setResolution(event.target.value)} rows={3} maxLength={20_000} /></label>
            <Button type="submit" loading={saving}>Save maintenance case</Button>
          </form>
        </Card> : null}
        <Card title="Incident records" headerAction={<ClipboardList size={18} aria-hidden="true" />}>
          <div className="row" style={{ marginBottom: "0.75rem", gap: "0.5rem", flexWrap: "wrap" }}>
            {(["ALL", "NEW", "OPEN", "RESOLVED"] as const).map((tab) => (
              <Button key={tab} size="sm" variant={statusTab === tab ? "primary" : "ghost"} onClick={() => setStatusTab(tab)}>{tab === "ALL" ? "All" : tab.charAt(0) + tab.slice(1).toLowerCase()}</Button>
            ))}
          </div>
          {isPending ? <LoadingIndicator label="Loading maintenance history" /> : hasError ? <ErrorState title="Maintenance history unavailable" description="Case, machine, or diagnostic history could not be loaded." action={<Button variant="secondary" onClick={() => void Promise.all([casesQuery.refetch(), machinesQuery.refetch(), diagnosticsQuery.refetch()])}>Retry</Button>} /> : tabCases.length ? (
            <div className="workspace-card-grid">
              {tabCases.map(({ maintenanceCase, category, diagnosis }) => <article className="workspace-case-card" key={maintenanceCase.id}>
                <div className="workspace-card-heading"><Wrench size={17} aria-hidden="true" /><strong>{maintenanceCase.title}</strong><Badge tone={maintenanceCase.status === "RESOLVED" || maintenanceCase.status === "CLOSED" ? "success" : "warning"}>{maintenanceCase.status}</Badge></div>
                <dl className="workspace-details workspace-details--compact">
                  <div><dt>Machine</dt><dd>{machineById.get(maintenanceCase.machineId)?.name ?? "Unknown machine"}</dd></div>
                  <div><dt>Asset category</dt><dd>{category.replaceAll("_", " ").toLowerCase()}</dd></div>
                  <div><dt>Confirmed diagnosis</dt><dd>{diagnosis ?? "Not linked"}</dd></div>
                  <div><dt>Incident date</dt><dd>{maintenanceCase.occurredAt ? new Date(maintenanceCase.occurredAt).toLocaleDateString() : "Not recorded"}</dd></div>
                </dl>
                {maintenanceCase.description ? <p className="workspace-muted">{maintenanceCase.description}</p> : null}
                {maintenanceCase.resolution ? <p className="workspace-callout"><strong>Repair action / outcome</strong><br />{maintenanceCase.resolution}</p> : null}
              </article>)}
            </div>
          ) : <EmptyState title="No incident history" description="Recorded maintenance cases and confirmed outcomes will appear here." />}
        </Card>
        <Card title="Similar cases" headerAction={<Wrench size={18} aria-hidden="true" />}>
          {categoryCases.length ? <div className="workspace-card-grid workspace-card-grid--compact">{categoryCases.slice(0, 6).map(({ maintenanceCase, category, diagnosis }) => <article className="workspace-history-card" key={maintenanceCase.id}><strong>{maintenanceCase.title}</strong><span>{category.replaceAll("_", " ").toLowerCase()} · {diagnosis ?? "Diagnosis unconfirmed"}</span><small>{maintenanceCase.resolution ?? "No repair action recorded"}</small></article>)}</div> : <EmptyState title="Similar-case comparisons unavailable" description="Add maintenance cases with a machine and confirmed outcome to build a useful history." />}
        </Card>
      </div>
    </ResponsiveContainer>
  );
}
