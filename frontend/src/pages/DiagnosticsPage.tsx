import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, FileUp, RefreshCw, ShieldCheck } from "lucide-react";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { z } from "zod";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer as ChartContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingIndicator, PageHeader, ResponsiveContainer, Select } from "../components/ui";
import { ApiClientError, apiMutate } from "../lib/api";
import { DiagnosticSchema, MachineSchema, getData } from "../lib/workspace";
import { healthIndex, healthOf } from "../lib/admin";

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

function parseSignal(text: string): number[] {
  const cells = text.trim().split(/[,\s;]+/).filter(Boolean);
  if (cells.length && /^(value|signal|vibration|sample)$/i.test(cells[0] ?? "")) cells.shift();
  const signal = cells.map((cell) => Number(cell));
  if (signal.some((value) => !Number.isFinite(value))) throw new Error("The file must contain only numeric vibration samples.");
  if (signal.length !== 2048) throw new Error(`Expected exactly 2,048 samples; found ${signal.length}.`);
  return signal;
}

function resultFrom(value: unknown) {
  const parsed = PredictionResultSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function DiagnosticsPage() {
  const { activeOrganization, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canRun = hasPermission("diagnostics:run");
  const machinesQuery = useQuery({
    queryKey: ["workspace", "machines", activeOrganization?.organizationId],
    queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal),
  });
  const diagnosticsQuery = useQuery({
    queryKey: ["workspace", "diagnostics", activeOrganization?.organizationId],
    queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal),
  });
  const [machineId, setMachineId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [signal, setSignal] = useState<number[] | null>(null);
  const [metadata, setMetadata] = useState<Metadata>(emptyMetadata);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [demoRunning, setDemoRunning] = useState(false);
  const [prediction, setPrediction] = useState<ReturnType<typeof resultFrom>>(null);

  const machineOptions = useMemo(() => machinesQuery.data?.items.map((machine) => ({ value: machine.id, label: `${machine.name} · ${machine.category.replaceAll("_", " ").toLowerCase()}` })) ?? [], [machinesQuery.data?.items]);
  const featureColumns = Array.isArray(prediction?.featureInformation["columns"])
    ? prediction.featureInformation["columns"].filter((column): column is string => typeof column === "string")
    : [];
  const setMetaField = (key: keyof Metadata) => (event: ChangeEvent<HTMLInputElement>) => setMetadata((current) => ({ ...current, [key]: event.target.value }));

  async function selectFile(nextFile: File | null) {
    setError(null);
    setNotice(null);
    setPrediction(null);
    setFile(null);
    setSignal(null);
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

  async function runDiagnostic(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!machineId || !signal) {
      setError("Select a machine and a valid sensor signal.");
      return;
    }
    const numericMetadata = Object.fromEntries(Object.entries(metadata).filter(([key]) => key !== "machine_type" && key !== "bearing_model" && key !== "sensor_mount").map(([key, value]) => [key, Number(value)]));
    if (Object.values(numericMetadata).some((value) => !Number.isFinite(value)) || !metadata.machine_type.trim() || !metadata.bearing_model.trim() || !metadata.sensor_mount.trim()) {
      setError("Complete all sensor and operating metadata fields before running the model.");
      return;
    }
    setRunning(true);
    try {
      const response = await apiMutate("POST", "/diagnostics/predict", {
        schema: DiagnosticResponseSchema,
        body: { machineId, signal, samplingFrequencyHz: 2048, metadata: { ...numericMetadata, machine_type: metadata.machine_type, bearing_model: metadata.bearing_model, sensor_mount: metadata.sensor_mount } },
        timeoutMs: 30_000,
      });
      setPrediction(resultFrom(response.data.result));
      setNotice("Diagnostic completed and saved to this organization’s history.");
      await queryClient.invalidateQueries({ queryKey: ["workspace", "diagnostics"] });
      await queryClient.invalidateQueries({ queryKey: ["workspace", "machine-history", machineId] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "Diagnostic could not be completed.");
    } finally {
      setRunning(false);
    }
  }

  async function runDemoDiagnostic() {
    const machine = machinesQuery.data?.items?.[0];
    if (!machine) {
      setError("No machines available for demo diagnostic.");
      return;
    }
    setDemoRunning(true);
    setError(null);
    try {
      const signal = Array.from({ length: 2048 }, (_, i) => Math.sin((2 * Math.PI * 50 * i) / 2048) + (Math.random() - 0.5) * 0.1);
      const response = await apiMutate("POST", "/diagnostics/predict", {
        schema: DiagnosticResponseSchema,
        body: { machineId: machine.id, signal, samplingFrequencyHz: 2048, metadata: { rpm: 1500, load_pct: 60, power_kw: 75, age_years: 5, temperature_c: 45, machine_type: machine.category, bearing_model: machine.model ?? "6205", sensor_mount: "DE" } },
        timeoutMs: 30_000,
      });
      setPrediction(resultFrom(response.data.result));
      setNotice("Demo diagnostic completed and saved.");
      await queryClient.invalidateQueries({ queryKey: ["workspace", "diagnostics"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "Demo diagnostic could not be completed.");
    } finally {
      setDemoRunning(false);
    }
  }

  const healthIdx = useMemo(() => healthIndex(diagnosticsQuery.data ?? []), [diagnosticsQuery.data]);

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Condition monitoring" title="Diagnostics" description="Validate a vibration signal, run the organization’s configured model, and review the persisted prediction." actions={canRun ? <Button leadingIcon={<Activity size={16} aria-hidden="true" />} loading={demoRunning} onClick={() => void runDemoDiagnostic()}>Run demo diagnostic</Button> : undefined} />
      <div className="stack">
        {notice ? <p className="workspace-success" role="status">{notice}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}
        <div className="grid grid--2">
          <Card title="Run a vibration diagnostic" headerAction={<Activity size={18} aria-hidden="true" />}>
            {canRun ? (
              <form className="stack" onSubmit={(event) => void runDiagnostic(event)}>
                {machinesQuery.isPending ? <LoadingIndicator label="Loading machines" /> : machinesQuery.isError ? <ErrorState title="Machines unavailable" description="Retry to load machines before starting a diagnostic." action={<Button variant="secondary" onClick={() => void machinesQuery.refetch()}>Retry</Button>} /> : (
                  <>
                    <Select label="Machine" value={machineId} placeholder="Choose a machine" options={machineOptions} onChange={(event) => {
                      setMachineId(event.target.value);
                      const selected = machinesQuery.data?.items.find((item) => item.id === event.target.value);
                      if (selected) setMetadata((current) => ({ ...current, machine_type: selected.category, bearing_model: selected.model ?? current.bearing_model }));
                    }} />
                    <label className="field">
                      <span className="field__label">Vibration signal (CSV or TXT)</span>
                      <input className="control workspace-file-input" type="file" accept=".csv,.txt,text/csv,text/plain" disabled={running} onChange={(event) => void selectFile(event.target.files?.[0] ?? null)} />
                      <span className="field__hint">Exactly 2,048 finite numeric samples; sampled at 2,048 Hz. Data is processed for this run and not stored as a source file.</span>
                    </label>
                    {file && signal ? <div className="workspace-file-summary"><FileUp size={16} aria-hidden="true" /><span>{file.name}</span><Badge tone="success">{signal.length.toLocaleString()} samples</Badge></div> : null}
                    <div className="workspace-form-grid">
                      <Input label="RPM" type="number" min="1" value={metadata.rpm} onChange={setMetaField("rpm")} required />
                      <Input label="Load (%)" type="number" min="0" max="100" value={metadata.load_pct} onChange={setMetaField("load_pct")} required />
                      <Input label="Power (kW)" type="number" min="0.1" value={metadata.power_kw} onChange={setMetaField("power_kw")} required />
                      <Input label="Machine age (years)" type="number" min="0" value={metadata.age_years} onChange={setMetaField("age_years")} required />
                      <Input label="Temperature (°C)" type="number" value={metadata.temperature_c} onChange={setMetaField("temperature_c")} required />
                      <Input label="Machine type" value={metadata.machine_type} onChange={setMetaField("machine_type")} required />
                      <Input label="Bearing model" value={metadata.bearing_model} onChange={setMetaField("bearing_model")} required />
                      <Input label="Sensor mount" value={metadata.sensor_mount} onChange={setMetaField("sensor_mount")} required />
                    </div>
                    <div className="row">
                      <Button type="submit" loading={running} disabled={!machineId || !signal} leadingIcon={<Activity size={16} aria-hidden="true" />}>{running ? "Running diagnostic…" : "Run diagnostic"}</Button>
                      {running ? <span className="workspace-muted">Validating signal and waiting for model inference</span> : null}
                    </div>
                  </>
                )}
              </form>
            ) : <EmptyState title="Diagnostic permission required" description="Your organization role does not allow running diagnostics." />}
          </Card>
          <Card title="Latest diagnostic result" headerAction={<ShieldCheck size={18} aria-hidden="true" />}>
            {prediction ? (
              <div className="stack">
                <div className="workspace-result-head"><span className="workspace-result-label">Predicted class</span><strong>{prediction.predictedFault.replaceAll("_", " ")}</strong><Badge tone={prediction.predictedFault === "healthy" ? "success" : "warning"}>{(prediction.confidence * 100).toFixed(1)}% confidence</Badge></div>
                <div className="workspace-chart workspace-chart--tall">
                  <ChartContainer width="100%" height="100%">
                    <BarChart data={Object.entries(prediction.classProbabilities).map(([fault, probability]) => ({ fault: fault.replaceAll("_", " "), probability: probability * 100 }))} layout="vertical" margin={{ left: 16, right: 20 }}>
                      <CartesianGrid stroke="var(--color-border)" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                      <YAxis type="category" dataKey="fault" width={104} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                      <Tooltip formatter={(value) => [`${Number(value).toFixed(1)}%`, "Probability"]} />
                      <Bar dataKey="probability" name="Probability" fill="var(--color-accent)" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ChartContainer>
                </div>
                {signal ? <div><h3 className="workspace-subtitle">Signal preview</h3><div className="workspace-chart workspace-chart--signal"><ChartContainer width="100%" height="100%"><LineChart data={signal.slice(0, 256).map((value, index) => ({ sample: index + 1, amplitude: value }))}><CartesianGrid stroke="var(--color-border)" /><XAxis dataKey="sample" tick={{ fill: "var(--color-text-muted)", fontSize: 10 }} /><YAxis tick={{ fill: "var(--color-text-muted)", fontSize: 10 }} /><Tooltip /><Line type="monotone" dataKey="amplitude" dot={false} stroke="var(--chart-1)" strokeWidth={1.5} /></LineChart></ChartContainer></div></div> : null}
                <div className="workspace-details"><div><dt>Model version</dt><dd>{prediction.modelVersion}</dd></div><div><dt>Inference time</dt><dd>{prediction.processingTimeMs.toFixed(1)} ms</dd></div><div><dt>Features</dt><dd>{featureColumns.length || "—"}</dd></div></div>
                {featureColumns.length ? <div><h3 className="workspace-subtitle">Model feature set</h3><ul className="workspace-feature-tags">{featureColumns.map((column) => <li key={column}>{column}</li>)}</ul></div> : null}
              </div>
            ) : <EmptyState title="No prediction in this session" description="Validated inputs and model results will appear here after a diagnostic run." />}
          </Card>
        </div>
        <Card title="Machine health report" headerAction={<ShieldCheck size={18} aria-hidden="true" />}>
          {machinesQuery.isPending ? <LoadingIndicator label="Loading machines" /> : (
            <div className="workspace-table-desktop">
              <table className="schema-table">
                <thead><tr><th>Machine</th><th>Category</th><th>Health</th><th>Year running (installed)</th><th>Condition</th></tr></thead>
                <tbody>
                  {(machinesQuery.data?.items ?? []).map((m) => {
                    const h = healthOf(m.id, healthIdx);
                    const installed = (m.metadata as any)?.installedAt;
                    return (
                      <tr key={m.id}>
                        <td><strong>{m.name}</strong></td>
                        <td>{m.category.replaceAll("_", " ").toLowerCase()}</td>
                        <td><Badge tone={h === "healthy" ? "success" : h === "attention" ? "warning" : "neutral"}>{h === "not_assessed" ? "Not assessed" : h === "healthy" ? "Healthy" : "Attention"}</Badge></td>
                        <td>{installed ? new Date(installed).getFullYear() : "—"}</td>
                        <td>{h === "attention" ? "Needs inspection" : h === "healthy" ? "Operating normally" : "No data"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Recent diagnostic history" headerAction={<Button size="sm" variant="ghost" leadingIcon={<RefreshCw size={14} aria-hidden="true" />} onClick={() => void diagnosticsQuery.refetch()}>Refresh</Button>}>
          {diagnosticsQuery.isPending ? <LoadingIndicator label="Loading diagnostic history" /> : diagnosticsQuery.isError ? <ErrorState title="Diagnostic history unavailable" description="Try again to load recent runs." action={<Button variant="secondary" onClick={() => void diagnosticsQuery.refetch()}>Retry</Button>} /> : diagnosticsQuery.data?.length ? (
            <div className="workspace-card-grid workspace-card-grid--compact">
              {diagnosticsQuery.data.slice(0, 8).map((item) => <article className="workspace-history-card" key={item.id}><strong>{item.faultClass ?? item.status}</strong><span>{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Time unavailable"}</span><Badge tone={item.status === "COMPLETED" ? "success" : item.status === "FAILED" ? "danger" : "warning"}>{item.status}</Badge></article>)}
            </div>
          ) : <EmptyState title="No diagnostics recorded" description="Your completed model runs will be listed here." />}
        </Card>
      </div>
    </ResponsiveContainer>
  );
}
