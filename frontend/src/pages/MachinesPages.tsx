import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Box, CircleDot, MapPin, Plus, Search, Wrench, Zap } from "lucide-react";
import { useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingIndicator, PageHeader, ResponsiveContainer, Select } from "../components/ui";
import { ApiClientError, apiMutate } from "../lib/api";
import { CaseSchema, DiagnosticSchema, InvestigationSchema, MachineSchema, getData, listSchema } from "../lib/workspace";
import { healthIndex, healthOf } from "../lib/admin";

const MachineListSchema = listSchema(MachineSchema);
const DiagnosticListSchema = z.array(DiagnosticSchema);
const MachineHistorySchema = z.object({
  machineId: z.string(),
  uploads: z.array(z.object({ id: z.string(), fileName: z.string(), status: z.string(), createdAt: z.string() }).passthrough()),
  diagnostics: z.array(DiagnosticSchema),
  maintenanceCases: z.array(CaseSchema),
  investigations: z.array(InvestigationSchema),
});

type MachineForm = {
  name: string;
  externalId: string;
  category: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  location: string;
  criticality: string;
};

const emptyMachine: MachineForm = {
  name: "",
  externalId: "",
  category: "ELECTRIC_MOTOR",
  manufacturer: "",
  model: "",
  serialNumber: "",
  location: "",
  criticality: "3",
};

const categoryOptions = [
  { value: "ELECTRIC_MOTOR", label: "Electric motor" },
  { value: "ROLLING_BEARING", label: "Rolling bearing" },
  { value: "OTHER", label: "Other" },
];

const HEALTH_LABEL = { healthy: "Healthy", attention: "Defective", not_assessed: "Not assessed" } as const;
const HEALTH_TONE = { healthy: "success", attention: "warning", not_assessed: "neutral" } as const;

function categoryIcon(category: string, size = 20): ReactNode {
  if (category === "ELECTRIC_MOTOR") return <span className="machine-icon machine-icon--motor"><Zap size={size} aria-hidden="true" /></span>;
  if (category === "ROLLING_BEARING") return <span className="machine-icon machine-icon--bearing"><CircleDot size={size} aria-hidden="true" /></span>;
  return <span className="machine-icon machine-icon--other"><Box size={size} aria-hidden="true" /></span>;
}

function machineBody(form: MachineForm) {
  return {
    name: form.name.trim(),
    externalId: form.externalId.trim() || null,
    category: form.category,
    manufacturer: form.manufacturer.trim() || null,
    model: form.model.trim() || null,
    serialNumber: form.serialNumber.trim() || null,
    location: form.location.trim() || null,
    criticality: Number(form.criticality),
  };
}

function MachineFormFields({ value, onChange }: { value: MachineForm; onChange: (value: MachineForm) => void }) {
  const field = (key: keyof MachineForm) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...value, [key]: event.target.value });
  return (
    <div className="workspace-form-grid">
      <Input label="Machine name" value={value.name} onChange={field("name")} required maxLength={160} />
      <Input label="External ID" value={value.externalId} onChange={field("externalId")} maxLength={100} />
      <Select label="Category" value={value.category} options={categoryOptions} onChange={field("category")} />
      <Input label="Manufacturer" value={value.manufacturer} onChange={field("manufacturer")} maxLength={120} />
      <Input label="Model" value={value.model} onChange={field("model")} maxLength={120} />
      <Input label="Serial number" value={value.serialNumber} onChange={field("serialNumber")} maxLength={120} />
      <Input label="Location" value={value.location} onChange={field("location")} maxLength={240} />
      <Input label="Criticality (1–5)" type="number" min={1} max={5} value={value.criticality} onChange={field("criticality")} />
    </div>
  );
}

export function MachinesPage() {
  const { hasPermission, activeOrganization } = useAuth();
  const queryClient = useQueryClient();
  const canWrite = hasPermission("machines:write");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [healthFilter, setHealthFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyMachine);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const query = useQuery({
    queryKey: ["workspace", "machines", activeOrganization?.organizationId],
    queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal),
  });
  const diagnosticsQuery = useQuery({
    queryKey: ["workspace", "diagnostics", activeOrganization?.organizationId],
    queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal),
  });
  const healthIdx = useMemo(() => healthIndex(diagnosticsQuery.data ?? []), [diagnosticsQuery.data]);
  const filtered = useMemo(() => (query.data?.items ?? []).filter((machine) => {
    const haystack = `${machine.name} ${machine.externalId ?? ""} ${machine.location ?? ""}`.toLowerCase();
    if (search.trim() && !haystack.includes(search.trim().toLowerCase())) return false;
    if (categoryFilter && machine.category !== categoryFilter) return false;
    if (healthFilter && healthFilter !== healthOf(machine.id, healthIdx)) return false;
    if (statusFilter === "active" && machine.archivedAt) return false;
    if (statusFilter === "archived" && !machine.archivedAt) return false;
    return true;
  }), [query.data?.items, search, categoryFilter, healthFilter, statusFilter, healthIdx]);

  async function createMachine(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      await apiMutate("POST", "/machines", { schema: z.object({ success: z.literal(true), data: MachineSchema }).passthrough(), body: machineBody(form) });
      setForm(emptyMachine);
      setShowForm(false);
      setFeedback("Machine added.");
      await queryClient.invalidateQueries({ queryKey: ["workspace", "machines"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "Machine could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Assets" title="Machine management" description="Browse organization assets and maintain machine identity, criticality, and location." actions={canWrite ? <Button leadingIcon={<Plus size={16} aria-hidden="true" />} onClick={() => setShowForm((open) => !open)}>Add machine</Button> : undefined} />
      <div className="stack">
        {feedback ? <p className="workspace-success" role="status">{feedback}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}
        {showForm && canWrite ? (
          <Card title="Register a machine">
            <form className="stack" onSubmit={(event) => void createMachine(event)}>
              <MachineFormFields value={form} onChange={setForm} />
              <div className="row"><Button type="submit" loading={saving}>Save machine</Button><Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button></div>
            </form>
          </Card>
        ) : null}
        <div className="admin-toolbar">
          <label className="workspace-search">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Search machines</span>
            <input className="control" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search machines, IDs, or locations" />
          </label>
          <Select label="Machine type" value={categoryFilter} options={[{ value: "", label: "All types" }, ...categoryOptions]} onChange={(event) => setCategoryFilter(event.target.value)} />
          <Select label="Condition" value={healthFilter} options={[{ value: "", label: "All conditions" }, { value: "healthy", label: "Healthy" }, { value: "attention", label: "Defective (flagged)" }, { value: "not_assessed", label: "Not assessed" }]} onChange={(event) => setHealthFilter(event.target.value)} />
          <Select label="Status" value={statusFilter} options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }, { value: "", label: "All" }]} onChange={(event) => setStatusFilter(event.target.value)} />
        </div>
        {query.isPending ? <LoadingIndicator label="Loading organization machines" /> : query.isError ? <Card><ErrorState title="Machines could not be loaded" description="The machine list is unavailable. Retry the request." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card> : filtered.length ? (
          <div className="workspace-card-grid">
            {filtered.map((machine) => {
              const health = healthOf(machine.id, healthIdx);
              return (
                <Card key={machine.id} as="article" className="workspace-machine-card">
                  <div className="workspace-card-heading">
                    {categoryIcon(machine.category)}
                    <div><h2>{machine.name}</h2><p>{machine.category.replaceAll("_", " ").toLowerCase()}</p></div>
                    <Badge tone={machine.archivedAt ? "neutral" : HEALTH_TONE[health]}>{machine.archivedAt ? "Archived" : HEALTH_LABEL[health]}</Badge>
                  </div>
                  <div className="workspace-machine-meta">
                    <span><MapPin size={14} aria-hidden="true" />{machine.location || "Location not set"}</span>
                    <span><Wrench size={14} aria-hidden="true" />Criticality {machine.criticality ?? "—"}/5</span>
                  </div>
                  <p className="workspace-muted">{[machine.manufacturer, machine.model, machine.serialNumber].filter(Boolean).join(" · ") || "No manufacturer or model recorded"}</p>
                  <Link to={`/machines/${machine.id}`} className="workspace-text-link">Machine details <span aria-hidden="true">→</span></Link>
                </Card>
              );
            })}
          </div>
        ) : <Card><EmptyState title={search ? "No matching machines" : "No machines found"} description={search ? "Try a different search term." : "Adjust the filters, or create a machine record to organize diagnostics and maintenance history."} action={!search && canWrite ? <Button onClick={() => setShowForm(true)}>Add machine</Button> : undefined} /></Card>}
      </div>
    </ResponsiveContainer>
  );
}

export function MachineDetailPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const machineQuery = useQuery({
    queryKey: ["workspace", "machine", id],
    queryFn: ({ signal }) => getData(`/machines/${id}`, MachineSchema, signal),
    enabled: Boolean(id),
  });
  const historyQuery = useQuery({
    queryKey: ["workspace", "machine-history", id],
    queryFn: ({ signal }) => getData(`/machines/${id}/history`, MachineHistorySchema, signal),
    enabled: Boolean(id),
  });
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<MachineForm>(emptyMachine);
  const canWrite = hasPermission("machines:write");
  const canArchive = hasPermission("machines:delete");

  async function saveMachine(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiMutate("PATCH", `/machines/${id}`, { schema: z.object({ success: z.literal(true), data: MachineSchema }).passthrough(), body: machineBody(form) });
      setEditing(false);
      setFeedback("Machine details updated.");
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["workspace", "machine", id] }), queryClient.invalidateQueries({ queryKey: ["workspace", "machines"] })]);
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "Machine details could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  async function archiveMachine() {
    if (!window.confirm("Archive this machine? It will remain in historical records.")) return;
    setError(null);
    try {
      await apiMutate("POST", `/machines/${id}/archive`, { schema: z.object({ success: z.literal(true), data: MachineSchema }).passthrough() });
      setFeedback("Machine archived.");
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["workspace", "machine", id] }), queryClient.invalidateQueries({ queryKey: ["workspace", "machines"] })]);
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "Machine could not be archived.");
    }
  }

  if (machineQuery.isPending) return <ResponsiveContainer><LoadingIndicator label="Loading machine details" /></ResponsiveContainer>;
  if (machineQuery.isError || !machineQuery.data) return <ResponsiveContainer><Card><ErrorState title="Machine unavailable" description="The machine may have been removed or you may not have permission to view it." action={<Link className="btn btn--secondary" to="/machines">Back to machines</Link>} /></Card></ResponsiveContainer>;

  const machine = machineQuery.data;
  const startEditing = () => {
    setForm({
      name: machine.name,
      externalId: machine.externalId ?? "",
      category: machine.category,
      manufacturer: machine.manufacturer ?? "",
      model: machine.model ?? "",
      serialNumber: machine.serialNumber ?? "",
      location: machine.location ?? "",
      criticality: String(machine.criticality ?? 3),
    });
    setEditing(true);
  };

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Machine details" title={machine.name} description={`${machine.category.replaceAll("_", " ").toLowerCase()} · ${machine.location ?? "Location not set"}`} actions={<Link className="btn btn--secondary" to="/machines">All machines</Link>} />
      <div className="stack">
        {feedback ? <p className="workspace-success" role="status">{feedback}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}
        <Card title="Asset information" headerAction={<div className="row">{canWrite ? <Button size="sm" variant="secondary" onClick={startEditing}>Edit details</Button> : null}{canArchive && !machine.archivedAt ? <Button size="sm" variant="danger" leadingIcon={<Archive size={14} aria-hidden="true" />} onClick={() => void archiveMachine()}>Archive</Button> : null}</div>}>
          {editing ? <form className="stack" onSubmit={(event) => void saveMachine(event)}><MachineFormFields value={form} onChange={setForm} /><div className="row"><Button type="submit" loading={saving}>Save changes</Button><Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button></div></form> : (
            <dl className="workspace-details">
              <div><dt>Status</dt><dd><Badge tone={machine.archivedAt ? "neutral" : "success"}>{machine.archivedAt ? "Archived" : "Active"}</Badge></dd></div>
              <div><dt>Manufacturer</dt><dd>{machine.manufacturer ?? "Not recorded"}</dd></div>
              <div><dt>Model</dt><dd>{machine.model ?? "Not recorded"}</dd></div>
              <div><dt>Serial number</dt><dd>{machine.serialNumber ?? "Not recorded"}</dd></div>
              <div><dt>Criticality</dt><dd>{machine.criticality ?? "—"} / 5</dd></div>
              <div><dt>Created</dt><dd>{machine.createdAt ? new Date(machine.createdAt).toLocaleDateString() : "Not available"}</dd></div>
            </dl>
          )}
        </Card>
        <div className="grid grid--2">
          <Card title="Diagnostic history">
            {historyQuery.isPending ? <LoadingIndicator label="Loading diagnostic history" /> : historyQuery.isError ? <ErrorState title="History unavailable" description="Try loading this machine history again." action={<Button variant="secondary" onClick={() => void historyQuery.refetch()}>Retry</Button>} /> : historyQuery.data?.diagnostics.length ? <ul className="workspace-record-list">{historyQuery.data.diagnostics.map((item) => <li key={item.id}><div><strong>{item.faultClass ?? item.status}</strong><small>{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Time unavailable"}</small></div><span>{item.confidence == null ? item.status : `${(item.confidence * 100).toFixed(1)}%`}</span></li>)}</ul> : <EmptyState title="No diagnostic history" description="Diagnostics for this machine will appear here." /> }
          </Card>
          <Card title="Sensor history">
            {historyQuery.isPending ? <LoadingIndicator label="Loading sensor history" /> : historyQuery.isError ? <ErrorState title="History unavailable" description="Try loading this machine history again." action={<Button variant="secondary" onClick={() => void historyQuery.refetch()}>Retry</Button>} /> : historyQuery.data?.uploads.length ? <ul className="workspace-record-list">{historyQuery.data.uploads.map((item) => <li key={item.id}><div><strong>{item.fileName}</strong><small>{new Date(item.createdAt).toLocaleString()}</small></div><Badge tone={item.status === "READY" ? "success" : "warning"}>{item.status}</Badge></li>)}</ul> : <EmptyState title="No sensor files recorded" description="A diagnostic signal can be processed from the diagnostics workspace. Sensor source files are not retained by prediction." action={<Link className="btn btn--secondary" to="/diagnostics">Go to diagnostics</Link>} /> }
          </Card>
        </div>
        <Card title="Related records">
          {historyQuery.data ? <div className="workspace-card-grid workspace-card-grid--compact">
            <div className="workspace-summary-tile"><strong>{historyQuery.data.maintenanceCases.length}</strong><span>Maintenance cases</span></div>
            <div className="workspace-summary-tile"><strong>{historyQuery.data.investigations.length}</strong><span>Investigations</span></div>
            <div className="workspace-summary-tile"><strong>{historyQuery.data.uploads.length}</strong><span>Sensor uploads</span></div>
          </div> : <LoadingIndicator label="Loading related records" />}
        </Card>
      </div>
    </ResponsiveContainer>
  );
}