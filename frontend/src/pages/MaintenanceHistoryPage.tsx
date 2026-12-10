import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { MechHeader, MechPanel, MechTabs } from "../components/engineer/Mech";
import { Badge, Button, EmptyState, ErrorState, Input, LoadingIndicator, ResponsiveContainer, Select } from "../components/ui";
import { ApiClientError, apiMutate } from "../lib/api";
import { CaseSchema, DiagnosticSchema, MachineSchema, getData, type MaintenanceCase } from "../lib/workspace";

const CaseListSchema = z.array(CaseSchema);
const MachineListSchema = z.object({ items: z.array(MachineSchema) });
const DiagnosticListSchema = z.array(DiagnosticSchema);
const CaseResponseSchema = z.object({ success: z.literal(true), data: CaseSchema }).passthrough();

type Bucket = "new" | "open" | "resolved";
type Tab = "ALL" | Bucket;
const NEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const TABS: { key: Tab; label: string }[] = [{ key: "ALL", label: "All" }, { key: "new", label: "New" }, { key: "open", label: "Open" }, { key: "resolved", label: "Resolved" }];

function bucketOf(item: MaintenanceCase): Bucket {
  if (item.status !== "OPEN") return "resolved";
  const created = new Date(item.createdAt ?? item.occurredAt ?? "").getTime();
  return Number.isFinite(created) && Date.now() - created < NEW_WINDOW_MS ? "new" : "open";
}

export function MaintenanceHistoryPage() {
  const { activeOrganization, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canWrite = hasPermission("machines:write");
  const isAdmin = activeOrganization?.role === "ADMIN";
  const casesQuery = useQuery({ queryKey: ["workspace", "cases", activeOrganization?.organizationId], queryFn: ({ signal }) => getData("/maintenance-cases", CaseListSchema, signal) });
  const machinesQuery = useQuery({ queryKey: ["workspace", "machines", activeOrganization?.organizationId], queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal) });
  const diagnosticsQuery = useQuery({ queryKey: ["workspace", "diagnostics", activeOrganization?.organizationId], queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal) });
  const [machineId, setMachineId] = useState("");
  const [tab, setTab] = useState<Tab>("ALL");
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const machineById = useMemo(() => new Map((machinesQuery.data?.items ?? []).map((machine) => [machine.id, machine])), [machinesQuery.data?.items]);
  const diagnosticById = useMemo(() => new Map((diagnosticsQuery.data ?? []).map((item) => [item.id, item])), [diagnosticsQuery.data]);

  const entries = useMemo(() => (casesQuery.data ?? []).map((maintenanceCase) => ({
    maintenanceCase,
    bucket: bucketOf(maintenanceCase),
    category: machineById.get(maintenanceCase.machineId)?.category ?? "Unknown",
    diagnosis: maintenanceCase.diagnosticId ? diagnosticById.get(maintenanceCase.diagnosticId)?.faultClass : null,
  })), [casesQuery.data, machineById, diagnosticById]);

  const counts = useMemo(() => ({
    ALL: entries.length,
    new: entries.filter((entry) => entry.bucket === "new").length,
    open: entries.filter((entry) => entry.bucket === "open").length,
    resolved: entries.filter((entry) => entry.bucket === "resolved").length,
  }), [entries]);

  const visible = entries.filter((entry) => tab === "ALL" || entry.bucket === tab);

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
      setShowForm(false);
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
      <MechHeader
        eyebrow="Reliability records"
        meta={`${counts.ALL} incidents on record`}
        title="Maintenance history"
        description="Review past incidents, confirmed diagnoses, and repair outcomes across all plant machines."
        actions={canWrite && !isAdmin ? (
          <Button leadingIcon={<Plus size={16} aria-hidden="true" />} onClick={() => setShowForm((open) => !open)}>{showForm ? "Close form" : "Record incident"}</Button>
        ) : undefined}
      />
      <div className="mech-board">
        {notice ? <p className="workspace-success" role="status">{notice}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}

        {isAdmin ? (
          <p className="mech-note">
            Incidents are recorded automatically from diagnostics and monitoring. Administrators review them here but cannot record incidents manually.
          </p>
        ) : null}

        {showForm && canWrite && !isAdmin ? (
          <MechPanel title="Record an incident" subtitle="Record what was found and, where known, the confirmed repair action.">
            <form className="stack" onSubmit={(event) => void createCase(event)}>
              <div className="workspace-form-grid">
                <Select label="Machine" placeholder="Select a machine" value={machineId} options={machinesQuery.data?.items.map((machine) => ({ value: machine.id, label: machine.name })) ?? []} onChange={(event) => setMachineId(event.target.value)} />
                <Input label="Incident title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={240} required />
              </div>
              <label className="field"><span className="field__label">Incident details</span><textarea className="control workspace-textarea" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={20_000} /></label>
              <label className="field"><span className="field__label">Confirmed repair action or outcome</span><textarea className="control workspace-textarea" value={resolution} onChange={(event) => setResolution(event.target.value)} rows={3} maxLength={20_000} /></label>
              <div className="row"><Button type="submit" loading={saving}>Save maintenance case</Button><Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button></div>
            </form>
          </MechPanel>
        ) : null}

        <MechPanel
          title="Incident records"
          subtitle={isPending ? "Loading records…" : `Showing ${visible.length} of ${counts.ALL} records`}
          actions={<MechTabs label="Filter incidents" value={tab} onChange={(key) => setTab(key as Tab)} items={TABS.map((item) => ({ key: item.key, label: item.label, count: counts[item.key] }))} />}
        >
          {isPending ? <LoadingIndicator label="Loading maintenance history" /> : hasError ? (
            <ErrorState title="Maintenance history unavailable" description="Case, machine, or diagnostic history could not be loaded." action={<Button variant="secondary" onClick={() => void Promise.all([casesQuery.refetch(), machinesQuery.refetch(), diagnosticsQuery.refetch()])}>Retry</Button>} />
          ) : visible.length ? (
            <div className="mech-cards mech-cards--three">
              {visible.map(({ maintenanceCase, diagnosis, category }) => (
                <article className="mech-card" key={maintenanceCase.id}>
                  <div className="mech-card__head">
                    <strong className="mech-card__title">{maintenanceCase.title}</strong>
                    <Badge tone={maintenanceCase.status === "OPEN" ? "warning" : "success"}>{maintenanceCase.status}</Badge>
                  </div>
                  <span className="mech-card__meta">
                    {machineById.get(maintenanceCase.machineId)?.externalId ?? "No plant ID"} · {maintenanceCase.occurredAt ? new Date(maintenanceCase.occurredAt).toLocaleDateString() : "Date not recorded"}
                  </span>
                  <p className="mech-card__note">
                    {maintenanceCase.description ?? `${category.replaceAll("_", " ").toLowerCase()} · ${diagnosis ?? "diagnosis not linked"}`}
                  </p>
                  <span className="mech-eyebrow">Repair action / outcome</span>
                  <p className="mech-card__box">{maintenanceCase.resolution ?? "No repair action recorded yet."}</p>
                </article>
              ))}
            </div>
          ) : <EmptyState title="No incident history" description="Recorded maintenance cases and confirmed outcomes will appear here." />}
        </MechPanel>
      </div>
    </ResponsiveContainer>
  );
}
