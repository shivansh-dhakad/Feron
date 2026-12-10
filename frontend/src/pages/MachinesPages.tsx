import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Box, CircleDot, Plus, Search, Zap } from "lucide-react";
import { useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { MechHeader, MechPanel, MechTiles } from "../components/engineer/Mech";
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingIndicator, ResponsiveContainer, Select } from "../components/ui";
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
  const [selectedId, setSelectedId] = useState("");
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

  const active = filtered.find((machine) => machine.id === selectedId) ?? filtered[0] ?? null;
  const activeHealth = active ? healthOf(active.id, healthIdx) : "not_assessed";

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
      <MechHeader
        eyebrow="Assets"
        meta={`Plant registry · ${filtered.length} of ${query.data?.items.length ?? 0} machines`}
        title="Machine registry"
        description="Search the asset register by name, plant ID, bay or model. Select a row to review its record."
        actions={canWrite ? (
          <Button leadingIcon={<Plus size={16} aria-hidden="true" />} onClick={() => setShowForm((open) => !open)}>
            {showForm ? "Close form" : "Add machine"}
          </Button>
        ) : undefined}
      />
      <div className="mech-board">
        {feedback ? <p className="workspace-success" role="status">{feedback}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}

        {showForm && canWrite ? (
          <MechPanel title="Register a machine" subtitle="Identity, location and criticality are used to rank work and scope documents.">
            <form className="stack" onSubmit={(event) => void createMachine(event)}>
              <MachineFormFields value={form} onChange={setForm} />
              <div className="row"><Button type="submit" loading={saving}>Save machine</Button><Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button></div>
            </form>
          </MechPanel>
        ) : null}

        <div className="mech-toolbar">
          <label className="mech-toolbar__search">
            <span className="field__label">Search registry</span>
            <span className="workspace-search">
              <Search size={17} aria-hidden="true" />
              <input className="control" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Machine name, plant ID, bay or model" />
            </span>
          </label>
          <Select label="Machine type" value={categoryFilter} options={[{ value: "", label: `All types (${query.data?.items.length ?? 0})` }, ...categoryOptions]} onChange={(event) => setCategoryFilter(event.target.value)} />
          <Select label="Condition" value={healthFilter} options={[{ value: "", label: "All conditions" }, { value: "healthy", label: "Healthy" }, { value: "attention", label: "Defective (flagged)" }, { value: "not_assessed", label: "Not assessed" }]} onChange={(event) => setHealthFilter(event.target.value)} />
          <Select label="Status" value={statusFilter} options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }, { value: "", label: "All" }]} onChange={(event) => setStatusFilter(event.target.value)} />
        </div>

        {query.isPending ? <LoadingIndicator label="Loading organization machines" /> : query.isError ? (
          <Card><ErrorState title="Machines could not be loaded" description="The machine list is unavailable. Retry the request." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card>
        ) : filtered.length ? (
          <div className="mech-split">
            <MechPanel
              title="Asset register"
              subtitle={`${filtered.length} ${filtered.length === 1 ? "machine" : "machines"} match the current filters.`}
            >
              <div className="mech-table-wrap mech-asset-register workspace-table-desktop">
                <table className="mech-table">
                  <thead>
                    <tr>
                      <th scope="col">Asset &amp; ID</th>
                      <th scope="col">Location</th>
                      <th scope="col">Model / bearing</th>
                      <th scope="col">Criticality</th>
                      <th scope="col">Condition</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((machine) => {
                      const health = healthOf(machine.id, healthIdx);
                      return (
                        <tr
                          key={machine.id}
                          data-clickable="true"
                          className={active?.id === machine.id ? "is-active" : undefined}
                          onClick={() => setSelectedId(machine.id)}
                          tabIndex={0}
                          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(machine.id); } }}
                        >
                          <td>
                            <span className="mech-table__strong">{machine.name}</span>
                            <span className="mech-table__sub">{machine.externalId ?? "No plant ID"} · {machine.category.replaceAll("_", " ").toLowerCase()}</span>
                          </td>
                          <td>{machine.location ?? "Location not set"}</td>
                          <td>{machine.model ?? "Not recorded"}</td>
                          <td className="mech-table__num">{machine.criticality ?? "—"}/5</td>
                          <td>
                            <Badge tone={machine.archivedAt ? "neutral" : HEALTH_TONE[health]}>
                              {machine.archivedAt ? "Archived" : HEALTH_LABEL[health]}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="workspace-mobile-list">
                {filtered.map((machine) => {
                  const health = healthOf(machine.id, healthIdx);
                  return (
                    <button
                      key={machine.id}
                      type="button"
                      className={`mech-row${active?.id === machine.id ? " is-active" : ""}`}
                      onClick={() => setSelectedId(machine.id)}
                    >
                      <span>
                        <span className="mech-row__title">{machine.name}<span className="mech-row__id">{machine.externalId ?? ""}</span></span>
                        <span className="mech-row__meta">{machine.location ?? "Location not set"} · {machine.model ?? "Model not recorded"} · criticality {machine.criticality ?? "—"}/5</span>
                      </span>
                      <Badge tone={machine.archivedAt ? "neutral" : HEALTH_TONE[health]}>{machine.archivedAt ? "Archived" : HEALTH_LABEL[health]}</Badge>
                    </button>
                  );
                })}
              </div>
            </MechPanel>

            <div className="mech-rail">
              {active ? (
                <article className="mech-rail-card mech-asset-record">
                  <div className="mech-rail-card__head">
                    <div className="mech-subhead">
                      <span className="mech-rail-label">Asset record</span>
                      <h2 className="mech-rail-title">{active.name}</h2>
                      <p className="mech-rail-sub">{active.location ?? "Location not set"}</p>
                    </div>
                    <Badge tone={active.archivedAt ? "neutral" : HEALTH_TONE[activeHealth]}>
                      {active.archivedAt ? "Archived" : HEALTH_LABEL[activeHealth]}
                    </Badge>
                  </div>
                  <MechTiles
                    items={[
                      { label: "Plant ID", value: active.externalId ?? "Not recorded" },
                      { label: "Criticality", value: `${active.criticality ?? "—"}/5` },
                      { label: "Manufacturer & model", value: [active.manufacturer, active.model].filter(Boolean).join(" · ") || "Not recorded" },
                      { label: "Serial number", value: active.serialNumber ?? "Not recorded" },
                    ]}
                  />
                  {canWrite ? <p className="mech-card__note">Use the machine page to edit identity, location or criticality.</p> : null}
                  <div className="mech-rail-actions">
                    <Link className="btn btn--primary" to={`/machines/${active.id}`}>Open machine</Link>
                    <Link className="btn btn--secondary" to={`/diagnostics?machine=${active.id}`}>Diagnose</Link>
                  </div>
                </article>
              ) : (
                <article className="mech-rail-card mech-asset-record">
                  <span className="mech-rail-label">Asset record</span>
                  <p className="workspace-muted">Select a machine in the register to see its record.</p>
                </article>
              )}
              <MechPanel title="Registry scope" subtitle="Filters apply to this list only. Authorization stays server-side.">
                <dl className="workspace-details workspace-details--compact">
                  <div><dt>Total assets</dt><dd>{query.data?.items.length ?? 0}</dd></div>
                  <div><dt>Matching</dt><dd>{filtered.length}</dd></div>
                  <div><dt>Defective</dt><dd>{filtered.filter((machine) => healthOf(machine.id, healthIdx) === "attention").length}</dd></div>
                  <div><dt>Not assessed</dt><dd>{filtered.filter((machine) => healthOf(machine.id, healthIdx) === "not_assessed").length}</dd></div>
                </dl>
              </MechPanel>
            </div>
          </div>
        ) : (
          <Card>
            <EmptyState title={search ? "No matching machines" : "No machines found"} description={search ? "Try a different search term." : "Adjust the filters, or create a machine record to organize diagnostics and maintenance history."} action={!search && canWrite ? <Button onClick={() => setShowForm(true)}>Add machine</Button> : undefined} />
          </Card>
        )}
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
      <MechHeader
        eyebrow="Machine details"
        meta={`${machine.category.replaceAll("_", " ").toLowerCase()} · ${machine.archivedAt ? "archived" : "active"}`}
        title={machine.name}
        description={machine.location ?? "Location not set"}
        actions={<div className="row"><Link className="btn btn--secondary" to={`/diagnostics?machine=${machine.id}`}>Diagnose</Link><Link className="btn btn--secondary" to="/machines">All machines</Link></div>}
      />
      <div className="mech-board">
        {feedback ? <p className="workspace-success" role="status">{feedback}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}
        <MechPanel
          title="Asset information"
          subtitle="Identity and criticality used across diagnostics, work orders and knowledge scope."
          actions={<div className="row">{canWrite ? <Button size="sm" variant="secondary" onClick={startEditing}>Edit details</Button> : null}{canArchive && !machine.archivedAt ? <Button size="sm" variant="danger" leadingIcon={<Archive size={14} aria-hidden="true" />} onClick={() => void archiveMachine()}>Archive</Button> : null}</div>}
        >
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
        </MechPanel>
        <div className="mech-split mech-split--even">
          <MechPanel title="Diagnostic history" subtitle="Model runs recorded for this machine.">
            {historyQuery.isPending ? <LoadingIndicator label="Loading diagnostic history" /> : historyQuery.isError ? <ErrorState title="History unavailable" description="Try loading this machine history again." action={<Button variant="secondary" onClick={() => void historyQuery.refetch()}>Retry</Button>} /> : historyQuery.data?.diagnostics.length ? <ul className="workspace-record-list">{historyQuery.data.diagnostics.map((item) => <li key={item.id}><div><strong>{item.faultClass ?? item.status}</strong><small>{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Time unavailable"}</small></div><span>{item.confidence == null ? item.status : `${(item.confidence * 100).toFixed(1)}%`}</span></li>)}</ul> : <EmptyState title="No diagnostic history" description="Diagnostics for this machine will appear here." />}
          </MechPanel>
          <MechPanel title="Sensor history" subtitle="Uploaded traces, if any were indexed.">
            {historyQuery.isPending ? <LoadingIndicator label="Loading sensor history" /> : historyQuery.isError ? <ErrorState title="History unavailable" description="Try loading this machine history again." action={<Button variant="secondary" onClick={() => void historyQuery.refetch()}>Retry</Button>} /> : historyQuery.data?.uploads.length ? <ul className="workspace-record-list">{historyQuery.data.uploads.map((item) => <li key={item.id}><div><strong>{item.fileName}</strong><small>{new Date(item.createdAt).toLocaleString()}</small></div><Badge tone={item.status === "READY" ? "success" : "warning"}>{item.status}</Badge></li>)}</ul> : <EmptyState title="No sensor files recorded" description="Sensor source files are not retained by prediction." action={<Link className="btn btn--secondary" to="/diagnostics">Go to diagnostics</Link>} />}
          </MechPanel>
        </div>
        <MechPanel title="Related records">
          {historyQuery.data ? <div className="mech-tiles">
            <div className="mech-tile"><dt>Maintenance cases</dt><dd>{historyQuery.data.maintenanceCases.length}</dd></div>
            <div className="mech-tile"><dt>Investigations</dt><dd>{historyQuery.data.investigations.length}</dd></div>
            <div className="mech-tile"><dt>Sensor uploads</dt><dd>{historyQuery.data.uploads.length}</dd></div>
            <div className="mech-tile"><dt>Criticality</dt><dd>{machine.criticality ?? "—"}/5</dd></div>
          </div> : <LoadingIndicator label="Loading related records" />}
        </MechPanel>
      </div>
    </ResponsiveContainer>
  );
}
