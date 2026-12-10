import { useQueryClient } from "@tanstack/react-query";
import { Archive, Pencil, Plus, Search, ShieldAlert } from "lucide-react";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, Input, LoadingIndicator, PageHeader, ResponsiveContainer, Select } from "../components/ui";
import { ApiClientError, apiMutate } from "../lib/api";
import {
  EMPTY_ASSET_PROFILE,
  LIFECYCLE_STATUSES,
  areaOf,
  assetProfile,
  healthIndex,
  healthOf,
  pretty,
  profileToMetadata,
  useAdminWorkspace,
  type AssetProfile,
  type LifecycleStatus,
} from "../lib/admin";
import type { Machine } from "../lib/workspace";

const MachineResponseSchema = z.object({ success: z.literal(true), data: z.unknown() }).passthrough();

const CATEGORY_OPTIONS = [
  { value: "ELECTRIC_MOTOR", label: "Electric motor" },
  { value: "ROLLING_BEARING", label: "Rolling bearing" },
  { value: "OTHER", label: "Other" },
];

const LIFECYCLE_OPTIONS = LIFECYCLE_STATUSES.map((status) => ({ value: status, label: pretty(status) }));

type AssetForm = {
  name: string;
  externalId: string;
  category: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  location: string;
  criticality: string;
  department: string;
  productionLine: string;
  ratedPowerKw: string;
  rpm: string;
  installedAt: string;
  lifecycle: LifecycleStatus;
  ownerUserId: string;
};

const EMPTY_FORM: AssetForm = {
  name: "",
  externalId: "",
  category: "ELECTRIC_MOTOR",
  manufacturer: "",
  model: "",
  serialNumber: "",
  location: "",
  criticality: "3",
  ...EMPTY_ASSET_PROFILE,
};

function profileOf(form: AssetForm): AssetProfile {
  return {
    department: form.department,
    productionLine: form.productionLine,
    ratedPowerKw: form.ratedPowerKw,
    rpm: form.rpm,
    installedAt: form.installedAt,
    lifecycle: form.lifecycle,
    ownerUserId: form.ownerUserId,
  };
}

function assetBody(form: AssetForm) {
  return {
    name: form.name.trim(),
    externalId: form.externalId.trim() || null,
    category: form.category,
    manufacturer: form.manufacturer.trim() || null,
    model: form.model.trim() || null,
    serialNumber: form.serialNumber.trim() || null,
    location: form.location.trim() || null,
    criticality: Number(form.criticality) || 3,
  };
}

function formFromMachine(machine: Machine): AssetForm {
  const profile = assetProfile(machine);
  return {
    name: machine.name,
    externalId: machine.externalId ?? "",
    category: machine.category,
    manufacturer: machine.manufacturer ?? "",
    model: machine.model ?? "",
    serialNumber: machine.serialNumber ?? "",
    location: machine.location ?? "",
    criticality: String(machine.criticality ?? 3),
    department: profile.department,
    productionLine: profile.productionLine,
    ratedPowerKw: profile.ratedPowerKw,
    rpm: profile.rpm,
    installedAt: profile.installedAt,
    lifecycle: profile.lifecycle,
    ownerUserId: profile.ownerUserId,
  };
}

function AssetFields({
  value,
  onChange,
  ownerOptions,
}: {
  value: AssetForm;
  onChange: (value: AssetForm) => void;
  ownerOptions: { value: string; label: string }[];
}) {
  const field = (key: keyof AssetForm) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...value, [key]: event.target.value });
  return (
    <div className="stack">
      <p className="workspace-subtitle">Asset identity</p>
      <div className="workspace-form-grid">
        <Input label="Machine name" value={value.name} onChange={field("name")} required maxLength={160} />
        <Input label="Machine ID" value={value.externalId} onChange={field("externalId")} maxLength={100} hint="Plant asset tag" />
        <Select label="Category" value={value.category} options={CATEGORY_OPTIONS} onChange={field("category")} />
        <Input label="Manufacturer" value={value.manufacturer} onChange={field("manufacturer")} maxLength={120} />
        <Input label="Model" value={value.model} onChange={field("model")} maxLength={120} />
        <Input label="Serial number" value={value.serialNumber} onChange={field("serialNumber")} maxLength={120} />
        <Input label="Location" value={value.location} onChange={field("location")} maxLength={240} />
        <Input label="Criticality (1–5)" type="number" min={1} max={5} value={value.criticality} onChange={field("criticality")} />
      </div>

      <p className="workspace-subtitle">Placement and nameplate</p>
      <div className="workspace-form-grid">
        <Input label="Department" value={value.department} onChange={field("department")} maxLength={120} />
        <Input label="Production line" value={value.productionLine} onChange={field("productionLine")} maxLength={120} />
        <Input label="Rated power (kW)" type="number" min={0} step="0.1" value={value.ratedPowerKw} onChange={field("ratedPowerKw")} />
        <Input label="Rated speed (RPM)" type="number" min={0} value={value.rpm} onChange={field("rpm")} />
        <Input label="Installation date" type="date" value={value.installedAt} onChange={field("installedAt")} />
        <Select label="Lifecycle status" value={value.lifecycle} options={LIFECYCLE_OPTIONS} onChange={field("lifecycle")} />
        <Select
          label="Responsible maintenance engineer"
          value={value.ownerUserId}
          options={[{ value: "", label: "Unassigned" }, ...ownerOptions]}
          onChange={field("ownerUserId")}
        />
      </div>
    </div>
  );
}

export function AdminAssetsPage() {
  const { hasPermission } = useAuth();
  const workspace = useAdminWorkspace();
  const queryClient = useQueryClient();
  const canWrite = hasPermission("machines:write");
  const canArchive = hasPermission("machines:delete");

  const [search, setSearch] = useState("");
  const [areaFilter, setAreaFilter] = useState("");
  const [lifecycleFilter, setLifecycleFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AssetForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const machines = workspace.machines.data?.items ?? [];
  const diagnostics = workspace.diagnostics.data ?? [];
  const cases = workspace.cases.data ?? [];
  const members = workspace.members.data ?? [];
  const index = useMemo(() => healthIndex(diagnostics), [diagnostics]);

  const ownerOptions = useMemo(
    () => members.map((member) => ({ value: member.userId, label: `${member.fullName} · ${member.role}` })),
    [members],
  );
  const ownerName = (userId: string) => members.find((member) => member.userId === userId)?.fullName ?? "Unknown engineer";

  const areaOptions = useMemo(() => {
    const areas = [...new Set(machines.filter((machine) => !machine.archivedAt).map((machine) => areaOf(machine)))].sort();
    return [{ value: "", label: "All areas" }, ...areas.map((area) => ({ value: area, label: area }))];
  }, [machines]);

  const openOrdersByMachine = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of cases) {
      if (item.status !== "OPEN") continue;
      counts.set(item.machineId, (counts.get(item.machineId) ?? 0) + 1);
    }
    return counts;
  }, [cases]);

  const filtered = useMemo(
    () =>
      machines.filter((machine) => {
        const haystack = `${machine.name} ${machine.externalId ?? ""} ${machine.location ?? ""} ${areaOf(machine)}`.toLowerCase();
        if (search.trim() && !haystack.includes(search.trim().toLowerCase())) return false;
        if (areaFilter && areaOf(machine) !== areaFilter) return false;
        if (lifecycleFilter && assetProfile(machine).lifecycle !== lifecycleFilter) return false;
        return true;
      }),
    [machines, search, areaFilter, lifecycleFilter],
  );

  const summary = useMemo(() => {
    const active = machines.filter((machine) => !machine.archivedAt);
    return {
      total: active.length,
      unassigned: active.filter((machine) => !assetProfile(machine).ownerUserId).length,
      decommissioned: machines.filter((machine) => assetProfile(machine).lifecycle === "DECOMMISSIONED").length,
      critical: active.filter((machine) => (machine.criticality ?? 0) >= 4).length,
    };
  }, [machines]);

  const beginCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setFeedback(null);
    setError(null);
  };

  const beginEdit = (machine: Machine) => {
    setEditingId(machine.id);
    setForm(formFromMachine(machine));
    setShowForm(true);
    setFeedback(null);
    setError(null);
  };

  async function saveAsset(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const machine = editingId ? machines.find((item) => item.id === editingId) : undefined;
      const body = { ...assetBody(form), metadata: profileToMetadata(profileOf(form), machine?.metadata) };
      if (editingId) {
        await apiMutate("PATCH", `/machines/${editingId}`, { schema: MachineResponseSchema, body });
        setFeedback("Asset record updated.");
      } else {
        await apiMutate("POST", "/machines", { schema: MachineResponseSchema, body });
        setFeedback("Asset registered.");
      }
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await queryClient.invalidateQueries({ queryKey: ["workspace", "machines"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "The asset record could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function archiveAsset(machine: Machine) {
    if (!window.confirm(`Deactivate ${machine.name}? Historical work orders and diagnostics are kept.`)) return;
    setError(null);
    try {
      await apiMutate("POST", `/machines/${machine.id}/archive`, { schema: MachineResponseSchema });
      setFeedback(`${machine.name} deactivated.`);
      await queryClient.invalidateQueries({ queryKey: ["workspace", "machines"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "The asset could not be deactivated.");
    }
  }

  return (
    <ResponsiveContainer size="wide" className="admin-board">
      <PageHeader
        eyebrow="Asset management"
        title="Asset register"
        description="Register, place, assign and retire plant equipment. Ownership and lifecycle are stored on the machine record and scoped to your organization."
        actions={
          canWrite ? (
            <Button leadingIcon={<Plus size={16} aria-hidden="true" />} onClick={beginCreate}>
              Register asset
            </Button>
          ) : undefined
        }
      />

      <div className="stack">
        {feedback ? <p className="workspace-success" role="status">{feedback}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}

        <section aria-label="Asset metrics" className="admin-kpis">
          <article className="admin-kpi">
            <p className="admin-kpi__label">Active assets</p>
            <p className="admin-kpi__value">{summary.total}</p>
          </article>
          <article className="admin-kpi">
            <p className="admin-kpi__label">High / critical</p>
            <p className="admin-kpi__value">{summary.critical}</p>
          </article>
          <article className={`admin-kpi${summary.unassigned ? " is-warning" : ""}`}>
            <p className="admin-kpi__label">Unassigned owner</p>
            <p className="admin-kpi__value">{summary.unassigned}</p>
          </article>
          <article className="admin-kpi">
            <p className="admin-kpi__label">Decommissioned</p>
            <p className="admin-kpi__value">{summary.decommissioned}</p>
          </article>
        </section>

        {showForm ? (
          <Card title={editingId ? "Edit asset record" : "Register a new asset"}>
            <form className="stack" onSubmit={(event) => void saveAsset(event)}>
              <AssetFields value={form} onChange={setForm} ownerOptions={ownerOptions} />
              <div className="row">
                <Button type="submit" loading={saving}>{editingId ? "Save changes" : "Save asset"}</Button>
                <Button variant="ghost" onClick={() => { setShowForm(false); setEditingId(null); }}>Cancel</Button>
              </div>
            </form>
          </Card>
        ) : null}

        <Card title="Filters">
          <div className="admin-toolbar">
            <label className="workspace-search" style={{ flex: "2 1 14rem" }}>
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">Search assets</span>
              <input
                className="control"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Asset name, ID, location, or area..."
              />
            </label>
            <Select label="Area" value={areaFilter} options={areaOptions} onChange={(event) => setAreaFilter(event.target.value)} />
            <Select
              label="Lifecycle"
              value={lifecycleFilter}
              options={[{ value: "", label: "All statuses" }, ...LIFECYCLE_OPTIONS]}
              onChange={(event) => setLifecycleFilter(event.target.value)}
            />
          </div>
        </Card>

        <Card title={`Asset records · ${filtered.length}`}>
          {workspace.machines.isPending ? (
            <LoadingIndicator label="Loading asset register" />
          ) : filtered.length ? (
            <>
              <div className="workspace-table-desktop">
                <table className="schema-table">
                  <thead>
                    <tr>
                      <th scope="col">Asset</th>
                      <th scope="col">Area</th>
                      <th scope="col">Criticality</th>
                      <th scope="col">Lifecycle</th>
                      <th scope="col">Responsible engineer</th>
                      <th scope="col">Health</th>
                      <th scope="col">Open work</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((machine) => {
                      const profile = assetProfile(machine);
                      const health = healthOf(machine.id, index);
                      return (
                        <tr key={machine.id}>
                          <td>
                            <Link to={`/machines/${machine.id}`}><strong>{machine.name}</strong></Link>
                            <br />
                            <small className="workspace-muted">{machine.externalId ?? "No plant ID"} · {pretty(machine.category)}</small>
                          </td>
                          <td>
                            {areaOf(machine)}
                            <br />
                            <small className="workspace-muted">{machine.location ?? "No location"}</small>
                          </td>
                          <td>{machine.criticality ?? "—"} / 5</td>
                          <td><Badge tone={machine.archivedAt ? "neutral" : profile.lifecycle === "UNDER_REPAIR" ? "warning" : "success"}>{machine.archivedAt ? "Archived" : pretty(profile.lifecycle)}</Badge></td>
                          <td>{profile.ownerUserId ? ownerName(profile.ownerUserId) : <span className="workspace-muted">Unassigned</span>}</td>
                          <td>
                            <Badge tone={health === "healthy" ? "success" : health === "attention" ? "warning" : "neutral"}>
                              {health === "not_assessed" ? "Not assessed" : health === "healthy" ? "Healthy" : "Attention"}
                            </Badge>
                          </td>
                          <td>{openOrdersByMachine.get(machine.id) ?? 0}</td>
                          <td>
                            <div className="row">
                              {canWrite ? (
                                <Button size="sm" variant="ghost" leadingIcon={<Pencil size={14} aria-hidden="true" />} onClick={() => beginEdit(machine)}>
                                  Edit
                                </Button>
                              ) : null}
                              {canArchive && !machine.archivedAt ? (
                                <Button size="sm" variant="ghost" leadingIcon={<Archive size={14} aria-hidden="true" />} onClick={() => void archiveAsset(machine)}>
                                  Deactivate
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="workspace-mobile-list">
                {filtered.map((machine) => {
                  const profile = assetProfile(machine);
                  const health = healthOf(machine.id, index);
                  return (
                    <article className="workspace-mobile-card" key={machine.id}>
                      <div className="workspace-card-heading">
                        <strong>{machine.name}</strong>
                        <Badge tone={health === "healthy" ? "success" : health === "attention" ? "warning" : "neutral"}>
                          {health === "not_assessed" ? "Not assessed" : health === "healthy" ? "Healthy" : "Attention"}
                        </Badge>
                      </div>
                      <span className="workspace-muted">{machine.externalId ?? "No plant ID"} · {areaOf(machine)}</span>
                      <dl className="workspace-details workspace-details--compact">
                        <div><dt>Lifecycle</dt><dd>{pretty(profile.lifecycle)}</dd></div>
                        <div><dt>Criticality</dt><dd>{machine.criticality ?? "—"} / 5</dd></div>
                        <div><dt>Engineer</dt><dd>{profile.ownerUserId ? ownerName(profile.ownerUserId) : "Unassigned"}</dd></div>
                        <div><dt>Open work</dt><dd>{openOrdersByMachine.get(machine.id) ?? 0}</dd></div>
                      </dl>
                      <div className="row">
                        <Link className="btn btn--secondary btn--sm" to={`/machines/${machine.id}`}>Details</Link>
                        {canWrite ? <Button size="sm" variant="ghost" onClick={() => beginEdit(machine)}>Edit</Button> : null}
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="px-4 py-2 bg-surface-container-lowest border-t border-outline-variant">
                <span className="text-sm text-muted tabular-nums">Showing {filtered.length} of {machines.length} asset records</span>
              </div>
            </>
          ) : (
            <EmptyState
              title={search || areaFilter || lifecycleFilter ? "No matching assets" : "No assets registered"}
              description={
                search || areaFilter || lifecycleFilter
                  ? "Adjust the search or filters."
                  : "Register a machine to record its location, production line, nameplate and responsible engineer."
              }
              action={!search && !areaFilter && !lifecycleFilter && canWrite ? <Button onClick={beginCreate}>Register asset</Button> : undefined}
            />
          )}
        </Card>

        <div className="workspace-callout">
          <strong>Lifecycle and ownership</strong>
          <p>
            <ShieldAlert size={14} aria-hidden="true" /> Deactivating an asset archives the machine record; diagnostics, work
            orders and investigations stay available for history. Use the lifecycle status for standby, repair or
            decommissioned states without losing the record.
          </p>
        </div>
      </div>
    </ResponsiveContainer>
  );
}
