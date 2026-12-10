import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, BarChart3, FileUp, FlaskConical, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { MechHeader, MechPanel } from "../components/engineer/Mech";
import { PredictionPanel, SignalCharts, SignalFacts } from "../components/engineer/EngineerPanels";
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingIndicator, ResponsiveContainer, Select } from "../components/ui";
import { ApiClientError, apiMutate } from "../lib/api";
import { confidenceLabel, demoSignal, parseSignal, prettyFault, signalStats, validationSummary } from "../lib/engineer";
import { DiagnosticSchema, MachineSchema, getData, type Machine } from "../lib/workspace";
import { assetProfile, formatDateTime, healthIndex, healthOf, type HealthEntry } from "../lib/admin";

const MachineListSchema = z.object({ items: z.array(MachineSchema) });
const DiagnosticListSchema = z.array(DiagnosticSchema);
const PredictionResultSchema = z.object({
  diagnosticId: z.string(),
  predictedFault: z.string(),
  classProbabilities: z.record(z.number()),
  confidence: z.number(),
  modelVersion: z.string(),
  featureInformation: z.record(z.unknown()),
  processingTimeMs: z.number(),
});
const DiagnosticResponseSchema = z.object({ success: z.literal(true), data: DiagnosticSchema }).passthrough();

type Metadata = { rpm: string; load_pct: string; power_kw: string; age_years: string; temperature_c: string; machine_type: string; bearing_model: string; sensor_mount: string };
const emptyMetadata: Metadata = { rpm: "", load_pct: "", power_kw: "", age_years: "", temperature_c: "", machine_type: "", bearing_model: "", sensor_mount: "" };
const demoMetadata: Metadata = { rpm: "1480", load_pct: "72", power_kw: "75", age_years: "5", temperature_c: "58", machine_type: "pump", bearing_model: "6205", sensor_mount: "bearing_housing" };

function resultFrom(value: unknown) {
  const parsed = PredictionResultSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function runningYears(machine: Machine): { years: string; since: string } {
  const installed = assetProfile(machine).installedAt;
  if (installed) {
    const time = new Date(installed).getTime();
    if (Number.isFinite(time)) {
      return { years: `${((Date.now() - time) / (365.25 * 86_400_000)).toFixed(1)} yrs`, since: String(new Date(time).getFullYear()) };
    }
  }
  const age = (machine.metadata as Record<string, unknown> | null | undefined)?.["ageYears"];
  if (typeof age === "number" && Number.isFinite(age)) return { years: `${age} yrs`, since: String(new Date().getFullYear() - Math.round(age)) };
  return { years: "—", since: "—" };
}

const HEALTH_LABEL = { healthy: "Healthy", attention: "Needs attention", not_assessed: "Not assessed" } as const;
const HEALTH_TONE = { healthy: "success", attention: "warning", not_assessed: "neutral" } as const;

function HealthReport({ machines, index }: { machines: Machine[]; index: Map<string, HealthEntry> }) {
  const [search, setSearch] = useState("");
  const [healthFilter, setHealthFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  const rows = useMemo(() => machines.filter((machine) => !machine.archivedAt).map((machine) => {
    const health = healthOf(machine.id, index);
    const diagnostic = index.get(machine.id)?.diagnostic;
    return { machine, health, diagnostic, ...runningYears(machine) };
  }), [machines, index]);

  const counts = useMemo(() => ({
    total: rows.length,
    healthy: rows.filter((row) => row.health === "healthy").length,
    attention: rows.filter((row) => row.health === "attention").length,
    notAssessed: rows.filter((row) => row.health === "not_assessed").length,
  }), [rows]);

  const visible = rows.filter((row) => {
    const needle = search.trim().toLowerCase();
    if (needle && !`${row.machine.name} ${row.machine.externalId ?? ""} ${row.machine.location ?? ""}`.toLowerCase().includes(needle)) return false;
    if (healthFilter && row.health !== healthFilter) return false;
    if (typeFilter && row.machine.category !== typeFilter) return false;
    return true;
  });

  const condition = (row: (typeof rows)[number]) =>
    row.health === "attention" ? `Needs inspection${row.diagnostic?.faultClass ? ` · ${row.diagnostic.faultClass.replaceAll("_", " ")}` : ""}`
      : row.health === "healthy" ? "Operating normally" : "No diagnostic on record";

  return (
    <MechPanel
      title="Machine health report"
      subtitle={
        <span className="mech-inline-stats">
          <span><b>{counts.total}</b> Total</span>
          <span className="is-success"><b>{counts.healthy}</b> Healthy</span>
          <span className="is-warning"><b>{counts.attention}</b> Attention</span>
          <span><b>{counts.notAssessed}</b> Not assessed</span>
        </span>
      }
      actions={
        <div className="row">
          <label className="workspace-search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Search machines</span>
            <input className="control control--sm" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search machine or ID…" />
          </label>
          <Select label="Health" hideLabel compact value={healthFilter} options={[{ value: "", label: "All health states" }, { value: "healthy", label: "Healthy" }, { value: "attention", label: "Needs attention" }, { value: "not_assessed", label: "Not assessed" }]} onChange={(event) => setHealthFilter(event.target.value)} />
          <Select label="Machine type" hideLabel compact value={typeFilter} options={[{ value: "", label: "All types" }, { value: "ELECTRIC_MOTOR", label: "Electric motor" }, { value: "ROLLING_BEARING", label: "Rolling bearing" }, { value: "OTHER", label: "Other" }]} onChange={(event) => setTypeFilter(event.target.value)} />
        </div>
      }
    >
      {visible.length ? (
        <>
          <div className="mech-table-wrap workspace-table-desktop">
            <table className="mech-table">
              <thead>
                <tr><th scope="col">Machine</th><th scope="col">Health</th><th scope="col">Latest finding</th><th scope="col">Confidence</th><th scope="col">Running</th><th scope="col">Last diagnosed</th></tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.machine.id}>
                    <td>
                      <span className="mech-table__strong">{row.machine.name}</span>
                      <span className="mech-table__sub">{row.machine.externalId ?? "No plant ID"} · {row.machine.category.replaceAll("_", " ").toLowerCase()}</span>
                    </td>
                    <td><Badge tone={HEALTH_TONE[row.health]}>{HEALTH_LABEL[row.health]}</Badge></td>
                    <td>{row.diagnostic?.faultClass ? row.diagnostic.faultClass.replaceAll("_", " ") : "—"}</td>
                    <td className="mech-table__num">{row.diagnostic?.confidence == null ? "—" : `${(row.diagnostic.confidence * 100).toFixed(1)}%`}</td>
                    <td className="mech-table__num">{row.years}</td>
                    <td>{row.diagnostic?.createdAt ? formatDateTime(row.diagnostic.createdAt) : "Never"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="workspace-mobile-list">
            {visible.map((row) => (
              <article className="workspace-mobile-card" key={row.machine.id}>
                <div className="workspace-card-heading"><strong>{row.machine.name}</strong><Badge tone={HEALTH_TONE[row.health]}>{HEALTH_LABEL[row.health]}</Badge></div>
                <p className="workspace-muted">{condition(row)}</p>
                <dl className="workspace-details workspace-details--compact">
                  <div><dt>Running</dt><dd>{row.years}</dd></div>
                  <div><dt>Confidence</dt><dd>{row.diagnostic?.confidence == null ? "—" : `${(row.diagnostic.confidence * 100).toFixed(1)}%`}</dd></div>
                </dl>
              </article>
            ))}
          </div>
        </>
      ) : <EmptyState title="No machines match" description="Adjust the filters, or run diagnostics to build the health report." />}
    </MechPanel>
  );
}

export function DiagnosticsPage() {
  const { activeOrganization, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = activeOrganization?.role === "ADMIN";
  const canRun = hasPermission("diagnostics:run") && !isAdmin;
  const machinesQuery = useQuery({
    queryKey: ["workspace", "machines", activeOrganization?.organizationId],
    queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal),
  });
  const diagnosticsQuery = useQuery({
    queryKey: ["workspace", "diagnostics", activeOrganization?.organizationId],
    queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal),
  });
  const [searchParams] = useSearchParams();
  const [machineId, setMachineId] = useState(() => searchParams.get("machine") ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [signal, setSignal] = useState<number[] | null>(null);
  const [usingDemo, setUsingDemo] = useState(false);
  const [metadata, setMetadata] = useState<Metadata>(emptyMetadata);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [prediction, setPrediction] = useState<ReturnType<typeof resultFrom>>(null);

  const machineItems = machinesQuery.data?.items ?? [];
  const machineOptions = useMemo(() => machineItems.filter((machine) => !machine.archivedAt).map((machine) => ({ value: machine.id, label: `${machine.name} · ${machine.category.replaceAll("_", " ").toLowerCase()}` })), [machineItems]);
  const featureColumns = Array.isArray(prediction?.featureInformation["columns"])
    ? prediction.featureInformation["columns"].filter((column): column is string => typeof column === "string")
    : [];
  const setMetaField = (key: keyof Metadata) => (event: ChangeEvent<HTMLInputElement>) => setMetadata((current) => ({ ...current, [key]: event.target.value }));
  const healthIdx = useMemo(() => healthIndex(diagnosticsQuery.data ?? []), [diagnosticsQuery.data]);
  const selectedMachine = machineItems.find((machine) => machine.id === machineId);
  const validation = signal ? validationSummary(signalStats(signal)) : null;
  const machineDiagnostics = useMemo(
    () => (diagnosticsQuery.data ?? []).filter((item) => item.machineId === machineId && item.status === "COMPLETED"),
    [diagnosticsQuery.data, machineId],
  );
  const previousRun = machineDiagnostics.find((item) => item.id !== prediction?.diagnosticId) ?? null;

  async function selectFile(nextFile: File | null) {
    setError(null);
    setNotice(null);
    setPrediction(null);
    setFile(null);
    setSignal(null);
    setUsingDemo(false);
    if (!nextFile) return;
    if (!/\.(csv|txt)$/i.test(nextFile.name)) {
      setError("Choose a CSV or TXT file containing one vibration sample per value.");
      return;
    }
    if (nextFile.size > 10 * 1024 * 1024) {
      setError("The selected file is larger than 10 MB.");
      return;
    }
    try {
      const parsedSignal = parseSignal(await nextFile.text());
      setFile(nextFile);
      setSignal(parsedSignal);
      setNotice(`${parsedSignal.length.toLocaleString()} samples validated from ${nextFile.name}. The source file is not retained.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The sensor file could not be read.");
    }
  }

  function loadDemoData() {
    setError(null);
    setPrediction(null);
    setFile(null);
    setSignal(demoSignal());
    setUsingDemo(true);
    setMetadata(demoMetadata);
    const target = machineId || machineOptions[0]?.value || "";
    if (target) setMachineId(target);
    setNotice("Demo vibration signal and operating data loaded. Choose a machine if needed, then run the diagnostic.");
  }

  async function submit(body: unknown, success: string) {
    setRunning(true);
    setError(null);
    try {
      const response = await apiMutate("POST", "/diagnostics/predict", { schema: DiagnosticResponseSchema, body, timeoutMs: 30_000 });
      setPrediction(resultFrom(response.data.result));
      setNotice(success);
      await queryClient.invalidateQueries({ queryKey: ["workspace", "diagnostics"] });
      await queryClient.invalidateQueries({ queryKey: ["workspace", "machine-history"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "Diagnostic could not be completed.");
    } finally {
      setRunning(false);
    }
  }

  async function runDiagnostic(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!machineId || !signal) {
      setError("Select a machine and provide a valid sensor signal (upload a file or load demo data).");
      return;
    }
    const numericMetadata = Object.fromEntries(Object.entries(metadata).filter(([key]) => key !== "machine_type" && key !== "bearing_model" && key !== "sensor_mount").map(([key, value]) => [key, Number(value)]));
    if (Object.values(numericMetadata).some((value) => !Number.isFinite(value)) || !metadata.machine_type.trim() || !metadata.bearing_model.trim() || !metadata.sensor_mount.trim()) {
      setError("Complete all sensor and operating metadata fields before running the model.");
      return;
    }
    await submit(
      { machineId, signal, samplingFrequencyHz: 2048, metadata: { ...numericMetadata, machine_type: metadata.machine_type, bearing_model: metadata.bearing_model, sensor_mount: metadata.sensor_mount } },
      "Diagnostic completed and saved to this organization’s history.",
    );
  }

  async function runDemoDiagnostic() {
    const target = machineId || machineOptions[0]?.value;
    if (!target) {
      setError("No machines available for a demo diagnostic.");
      return;
    }
    setNotice(null);
    await submit(
      { machineId: target, signal: demoSignal(), samplingFrequencyHz: 2048, metadata: { rpm: 1480, load_pct: 72, power_kw: 75, age_years: 5, temperature_c: 58, machine_type: "pump", bearing_model: "6205", sensor_mount: "bearing_housing" } },
      "Demo diagnostic completed and saved.",
    );
  }

  return (
    <ResponsiveContainer size="wide">
      <MechHeader
        eyebrow="Condition monitoring"
        meta="Vibration diagnostics · 2,048 samples at 2,048 Hz"
        title={isAdmin ? "Diagnostic reports" : "Diagnostics"}
        description={isAdmin ? "Fleet-wide health, running years and condition for every machine, drawn from completed diagnostics." : "Validate a 2,048 Hz vibration signal, run the fault classifier, and compare against earlier readings."}
        actions={canRun ? <Button leadingIcon={<Activity size={16} aria-hidden="true" />} loading={running} onClick={() => void runDemoDiagnostic()}>Run demo diagnostic</Button> : undefined}
      />
      <div className="mech-board">
        {notice ? <p className="workspace-success" role="status">{notice}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}

        {machinesQuery.isPending ? <LoadingIndicator label="Loading machines" /> : machinesQuery.isError ? (
          <Card><ErrorState title="Machines unavailable" description="Retry to load machines." action={<Button variant="secondary" onClick={() => void machinesQuery.refetch()}>Retry</Button>} /></Card>
        ) : isAdmin ? (
          <HealthReport machines={machineItems} index={healthIdx} />
        ) : null}

        {!isAdmin ? (
          <div className="mech-split">
            <MechPanel
              title="Run vibration diagnostic"
              subtitle="The raw signal is validated in memory. Source files are not stored."
              actions={<Button size="sm" variant="secondary" leadingIcon={<FlaskConical size={15} aria-hidden="true" />} onClick={loadDemoData} disabled={running}>Load sample values</Button>}
            >
              {canRun ? (
                <form className="stack" onSubmit={(event) => void runDiagnostic(event)}>
                  <Select label="Target machine" value={machineId} placeholder="Choose a machine…" options={machineOptions} onChange={(event) => {
                    setMachineId(event.target.value);
                    const selected = machineItems.find((item) => item.id === event.target.value);
                    if (selected) setMetadata((current) => ({ ...current, bearing_model: selected.model ?? current.bearing_model }));
                  }} />
                  <label className="field">
                    <span className="field__label">Vibration signal (CSV or TXT, 2,048 samples at 2,048 Hz)</span>
                    <input className="control workspace-file-input" type="file" accept=".csv,.txt,text/csv,text/plain" disabled={running} onChange={(event) => void selectFile(event.target.files?.[0] ?? null)} />
                    <span className="field__hint">Exactly 2,048 finite numeric samples. Not stored as a source file.</span>
                  </label>
                  {file && signal ? <div className="workspace-file-summary"><FileUp size={16} aria-hidden="true" /><span>{file.name}</span><Badge tone="success">{signal.length.toLocaleString()} samples</Badge></div> : null}
                  {usingDemo && signal ? <div className="workspace-file-summary"><FlaskConical size={16} aria-hidden="true" /><span>Demo signal</span><Badge tone="info">{signal.length.toLocaleString()} samples</Badge></div> : null}
                  <div className="workspace-form-grid">
                    <Input label="RPM" type="number" min="1" step="any" value={metadata.rpm} onChange={setMetaField("rpm")} required />
                    <Input label="Load (%)" type="number" min="0" max="100" step="any" value={metadata.load_pct} onChange={setMetaField("load_pct")} required />
                    <Input label="Temperature (°C)" type="number" step="any" value={metadata.temperature_c} onChange={setMetaField("temperature_c")} required />
                    <Input label="Power (kW)" type="number" min="0.1" step="any" value={metadata.power_kw} onChange={setMetaField("power_kw")} required />
                    <Input label="Bearing" value={metadata.bearing_model} onChange={setMetaField("bearing_model")} required />
                    <Input label="Sensor mount" value={metadata.sensor_mount} onChange={setMetaField("sensor_mount")} required />
                    <Input label="Machine type" value={metadata.machine_type} onChange={setMetaField("machine_type")} required />
                    <Input label="Machine age (years)" type="number" min="0" step="any" value={metadata.age_years} onChange={setMetaField("age_years")} required />
                  </div>
                  <div className="row">
                    <span className="workspace-muted">Raw signal is validated in memory and not stored.</span>
                    <Button type="submit" loading={running} disabled={!machineId || !signal} leadingIcon={<Activity size={16} aria-hidden="true" />}>{running ? "Running diagnostic…" : "Run diagnostic"}</Button>
                  </div>
                </form>
              ) : <EmptyState title="Diagnostic permission required" description="Your organization role does not allow running diagnostics." />}
            </MechPanel>

            <MechPanel
              title="Latest diagnostic result"
              subtitle={`${machineDiagnostics.length} readings in session`}
              actions={<ShieldCheck size={18} aria-hidden="true" />}
              className="mech-result-card"
            >
              {prediction ? (
                <div className="stack">
                  <PredictionPanel
                    machineName={selectedMachine?.name ?? "Selected machine"}
                    fault={prediction.predictedFault}
                    confidence={prediction.confidence}
                    probabilities={prediction.classProbabilities}
                    previous={previousRun ? { fault: previousRun.faultClass ?? null, confidence: previousRun.confidence ?? null, at: previousRun.createdAt ?? null } : null}
                  />
                  <dl className="workspace-details workspace-details--compact">
                    <div><dt>Model version</dt><dd>{prediction.modelVersion}</dd></div>
                    <div><dt>Inference time</dt><dd>{prediction.processingTimeMs.toFixed(1)} ms</dd></div>
                    <div><dt>Features</dt><dd>{featureColumns.length || "—"}</dd></div>
                  </dl>
                  {featureColumns.length ? <div><h3 className="workspace-subtitle">Model feature set</h3><ul className="workspace-feature-tags">{featureColumns.map((column) => <li key={column}>{column}</li>)}</ul></div> : null}
                </div>
              ) : (
                <div className="mech-empty-line">
                  <BarChart3 size={28} aria-hidden="true" />
                  <p><strong>No prediction in this session</strong></p>
                  <p className="workspace-muted">Select a machine and upload a vibration signal, or click Run demo diagnostic to preview a model prediction.</p>
                </div>
              )}
            </MechPanel>
          </div>
        ) : null}

        {signal && !isAdmin ? (
          <MechPanel
            title="Signal analysis"
            subtitle="Time-domain statistics and the magnitude spectrum of the loaded trace."
            actions={<Badge tone={validation?.ok ? "success" : "danger"}>{validation?.ok ? "Signal validated" : "Validation failed"}</Badge>}
          >
            <div className="mech-split mech-split--even">
              <SignalFacts signal={signal} />
              <dl className="workspace-details workspace-details--compact">
                <div><dt>Sample rate</dt><dd>2,048 Hz</dd></div>
                <div><dt>Expected samples</dt><dd>2,048</dd></div>
                <div><dt>Source</dt><dd>{file?.name ?? (usingDemo ? "Demo signal" : "Uploaded signal")}</dd></div>
                <div><dt>Machine</dt><dd>{selectedMachine?.name ?? "Not selected"}</dd></div>
              </dl>
            </div>
            <SignalCharts signal={signal} />
          </MechPanel>
        ) : null}

        {!isAdmin && !machinesQuery.isPending && !machinesQuery.isError ? <HealthReport machines={machineItems} index={healthIdx} /> : null}

        {!isAdmin ? (
          <MechPanel
            title="Compare with earlier readings"
            subtitle={machineId ? `Model class and confidence for ${selectedMachine?.name ?? "this machine"}.` : "Select a machine to view a trend."}
            actions={<Badge tone="neutral">{machineDiagnostics.length} on record</Badge>}
          >
            {!machineId ? (
              <p className="workspace-muted">Select a machine to compare its latest prediction with earlier runs.</p>
            ) : machineDiagnostics.length ? (
              <>
                <div className="mech-cards mech-cards--three">
                  {machineDiagnostics.slice(0, 6).map((item, index) => {
                    const older = machineDiagnostics[index + 1];
                    const delta = item.confidence != null && older?.confidence != null ? (item.confidence - older.confidence) * 100 : null;
                    return (
                      <article className="mech-card" key={item.id}>
                        <div className="mech-card__head">
                          <strong className="mech-card__title">{prettyFault(item.faultClass)}</strong>
                          <Badge tone={item.faultClass === "healthy" ? "success" : "warning"}>{confidenceLabel(item.confidence)}</Badge>
                        </div>
                        <span className="mech-card__meta">{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Time unavailable"}</span>
                        <span className="mech-card__note">{delta == null ? "No earlier run to compare" : `Model confidence ${delta >= 0 ? "up" : "down"} ${Math.abs(delta).toFixed(1)} points from the earlier run`}</span>
                      </article>
                    );
                  })}
                </div>
                <p className="workspace-footnote">Each reading keeps its own class and confidence. A change in the model score is a trend, not proof of a mechanical failure.</p>
              </>
            ) : <EmptyState title="No earlier readings" description="Run a diagnostic on this machine to build a comparison history." />}
          </MechPanel>
        ) : null}

        <MechPanel
          title="Recent diagnostic history"
          subtitle="Completed and failed model runs across the organization."
          actions={<Button size="sm" variant="ghost" leadingIcon={<RefreshCw size={14} aria-hidden="true" />} onClick={() => void diagnosticsQuery.refetch()}>Refresh</Button>}
        >
          {diagnosticsQuery.isPending ? <LoadingIndicator label="Loading diagnostic history" /> : diagnosticsQuery.isError ? <ErrorState title="Diagnostic history unavailable" description="Try again to load recent runs." action={<Button variant="secondary" onClick={() => void diagnosticsQuery.refetch()}>Retry</Button>} /> : diagnosticsQuery.data?.length ? (
            <div className="mech-cards mech-cards--three">
              {diagnosticsQuery.data.slice(0, 8).map((item) => (
                <article className="mech-card" key={item.id}>
                  <div className="mech-card__head">
                    <strong className="mech-card__title">{item.faultClass ?? item.status}</strong>
                    <Badge tone={item.status === "COMPLETED" ? "success" : item.status === "FAILED" ? "danger" : "warning"}>{item.status}</Badge>
                  </div>
                  <span className="mech-card__meta">{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Time unavailable"}</span>
                </article>
              ))}
            </div>
          ) : <EmptyState title="No diagnostics recorded" description="Completed model runs will be listed here." />}
        </MechPanel>
      </div>
    </ResponsiveContainer>
  );
}
