import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardCheck, FileCheck2, Paperclip } from "lucide-react";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, ResponsiveContainer, Select, Skeleton } from "../components/ui";
import { assetProfile } from "../lib/admin";
import { ApiClientError, apiMutate } from "../lib/api";
import { INSPECTION_CHECKS, OUTCOMES, buildPriority, confidenceLabel, prettyFault, workingMachines } from "../lib/engineer";
import { CaseSchema, DiagnosticSchema, MachineSchema, getData } from "../lib/workspace";

const MachineListSchema = z.object({ items: z.array(MachineSchema) });
const CaseListSchema = z.array(CaseSchema);
const DiagnosticListSchema = z.array(DiagnosticSchema);
const CaseResponseSchema = z.object({ success: z.literal(true), data: CaseSchema }).passthrough();

type Draft = { observations: string; parts: string; labor: string; repair: string; attachments: string[]; outcome: string };
const emptyDraft: Draft = { observations: "", parts: "", labor: "", repair: "", attachments: [], outcome: OUTCOMES[0] };

const OUTCOME_HINT = "Completion is saved as resolved work. An approver reviews the record in maintenance history.";

export function WorkOrdersPage() {
  const { activeOrganization, user, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const canWrite = hasPermission("machines:write");
  const orgId = activeOrganization?.organizationId;

  const machinesQuery = useQuery({
    queryKey: ["workspace", "machines", orgId],
    queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal),
  });
  const casesQuery = useQuery({
    queryKey: ["workspace", "cases", orgId],
    queryFn: ({ signal }) => getData("/maintenance-cases", CaseListSchema, signal),
  });
  const diagnosticsQuery = useQuery({
    queryKey: ["workspace", "diagnostics", orgId],
    queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal),
  });

  const [selectedId, setSelectedId] = useState(() => searchParams.get("order") ?? "");
  const [checked, setChecked] = useState<number[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const scope = useMemo(() => workingMachines(machinesQuery.data?.items ?? [], user?.id), [machinesQuery.data?.items, user?.id]);
  const machineIds = useMemo(() => new Set(scope.machines.map((machine) => machine.id)), [scope.machines]);
  const scopedCases = useMemo(
    () => (casesQuery.data ?? []).filter((item) => machineIds.has(item.machineId)),
    [casesQuery.data, machineIds],
  );
  const scopedDiagnostics = useMemo(
    () => (diagnosticsQuery.data ?? []).filter((item) => machineIds.has(item.machineId)),
    [diagnosticsQuery.data, machineIds],
  );
  const priority = useMemo(
    () => buildPriority({ machines: scope.machines, diagnostics: scopedDiagnostics, cases: scopedCases, investigations: [] }),
    [scope.machines, scopedDiagnostics, scopedCases],
  );

  const openOrders = priority.openOrders;
  const currentId = openOrders.some((item) => item.id === `wo-${selectedId}`) ? selectedId : openOrders[0]?.id.replace("wo-", "") ?? "";
  const currentCase = scopedCases.find((item) => item.id === currentId);
  const machine = scope.machines.find((item) => item.id === currentCase?.machineId);
  const machineProfile = machine ? assetProfile(machine) : null;
  const latestDiagnostic = scopedDiagnostics.find((item) => item.machineId === machine?.id && item.status === "COMPLETED");
  const completed = scopedCases.filter((item) => item.status !== "OPEN").slice(0, 4);
  const currentOrder = openOrders.find((item) => item.id === `wo-${currentId}`) ?? null;

  function selectOrder(id: string) {
    setSelectedId(id);
    setChecked([]);
    setDraft(emptyDraft);
    setError(null);
    setNotice(null);
  }

  function toggleCheck(index: number) {
    setChecked((list) => (list.includes(index) ? list.filter((item) => item !== index) : [...list, index]));
  }

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    setDraft((value) => ({ ...value, attachments: Array.from(event.target.files ?? []).map((file) => file.name) }));
  }

  async function submitCompletion(event: FormEvent) {
    event.preventDefault();
    if (!currentCase) return;
    if (!draft.observations.trim() || !draft.repair.trim()) {
      setError("Record your observations and the repair work before you submit.");
      return;
    }
    setSaving(true);
    setError(null);
    const record = [
      `Engineer observations: ${draft.observations.trim()}`,
      draft.parts.trim() ? `Spare parts: ${draft.parts.trim()}` : null,
      draft.labor.trim() ? `Labour: ${draft.labor.trim()}` : null,
      `Repair performed: ${draft.repair.trim()}`,
      `Outcome: ${draft.outcome}`,
      draft.attachments.length ? `Supporting files: ${draft.attachments.join(", ")}` : null,
      `Inspection checklist: ${checked.length} of ${INSPECTION_CHECKS.length} steps recorded`,
    ].filter(Boolean).join("\n\n");
    try {
      await apiMutate("PATCH", `/maintenance-cases/${currentCase.id}`, {
        schema: CaseResponseSchema,
        body: { resolution: record, status: "RESOLVED" },
      });
      setNotice("Completion submitted. The findings and repair are now in maintenance history.");
      setDraft(emptyDraft);
      setChecked([]);
      setSelectedId("");
      await queryClient.invalidateQueries({ queryKey: ["workspace", "cases"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "The completion could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const reload = () => void Promise.all([machinesQuery.refetch(), casesQuery.refetch(), diagnosticsQuery.refetch()]);
  const loading = machinesQuery.isPending || casesQuery.isPending;
  const failed = machinesQuery.isError || casesQuery.isError;

  return (
    <ResponsiveContainer size="wide">
      <PageHeader
        eyebrow="Field execution"
        title="Work orders"
        description="The work assigned to you, the machine behind it, the checklist that guards the inspection, and the record you submit when the work is done."
        actions={<Link className="btn btn--secondary" to="/workspace">My workspace</Link>}
      />
      <div className="eng-board">
        {notice ? <p className="workspace-success" role="status">{notice}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}

        {loading ? (
          <div className="eng-split" aria-busy="true">
            <Skeleton height="20rem" />
            <Skeleton height="20rem" />
          </div>
        ) : failed ? (
          <Card>
            <ErrorState title="Work orders unavailable" description="Machines or maintenance cases could not be loaded." action={<Button variant="secondary" onClick={reload}>Retry</Button>} />
          </Card>
        ) : (
          <>
            <div className="eng-split">
              <Card title={`Open work orders · ${openOrders.length}`} headerAction={<Badge tone={openOrders.length ? "warning" : "success"}>{openOrders.length ? "Open" : "Clear"}</Badge>}>
                {openOrders.length ? (
                  <div className="eng-list">
                    {openOrders.map((item) => {
                      const id = item.id.replace("wo-", "");
                      return (
                        <button key={item.id} type="button" className={`workspace-select-card${currentId === id ? " is-selected" : ""}`} onClick={() => selectOrder(id)}>
                          <span><strong>{item.title}</strong><small>{item.detail}</small></span>
                          <Badge tone={item.tone}>{item.badge}</Badge>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState title="No open work orders" description="Orders raised from diagnostics and recorded incidents appear here, ranked by urgency and machine criticality." />
                )}
              </Card>

              <div className="eng-stack">
                {currentCase ? (
                  <>
                    <Card title="Work order" headerAction={currentOrder ? <Badge tone={currentOrder.tone}>{currentOrder.badge}</Badge> : null}>
                      <div className="stack">
                        <div className="workspace-result-head">
                          <span className="workspace-result-label">{machine?.name ?? "Machine"}</span>
                          <strong>{currentCase.title}</strong>
                          <p className="workspace-muted">
                            {itemDetail(openOrders, currentId) ?? (currentCase.occurredAt ? new Date(currentCase.occurredAt).toLocaleDateString() : "Date not recorded")}
                          </p>
                        </div>
                        {currentCase.description ? <p>{currentCase.description}</p> : <p className="workspace-muted">No issue description was recorded on this order.</p>}
                        {latestDiagnostic ? (
                          <p className="workspace-callout">
                            Latest model class: {prettyFault(latestDiagnostic.faultClass)} at {confidenceLabel(latestDiagnostic.confidence)} model confidence. This is a classifier score, not a confirmed fault.
                          </p>
                        ) : (
                          <p className="workspace-muted">No completed diagnostic is on record for this machine. Use diagnostics before you decide on a repair.</p>
                        )}
                        <div className="row">
                          <Link className="btn btn--primary" to={`/diagnostics?machine=${currentCase.machineId}`}>Run diagnostics</Link>
                          <Link className="btn btn--secondary" to={`/machines/${currentCase.machineId}`}>Open machine</Link>
                          {canWrite ? null : <p className="workspace-muted">Your role cannot complete work orders.</p>}
                        </div>
                      </div>
                    </Card>
                    <Card title="Machine record" headerAction={<Link className="workspace-text-link" to={`/diagnostics?machine=${currentCase.machineId}`}>Diagnose</Link>}>
                      <dl className="workspace-details workspace-details--compact">
                        <div><dt>Plant ID</dt><dd>{machine?.externalId ?? "Not recorded"}</dd></div>
                        <div><dt>Type</dt><dd>{machine?.category.replaceAll("_", " ").toLowerCase() ?? "—"}</dd></div>
                        <div><dt>Location</dt><dd>{machine?.location ?? machineProfile?.productionLine ?? "Not recorded"}</dd></div>
                        <div><dt>Criticality</dt><dd>{machine?.criticality ?? "—"}/5</dd></div>
                        <div><dt>Manufacturer</dt><dd>{machine?.manufacturer ?? "Not recorded"}</dd></div>
                        <div><dt>Model</dt><dd>{machine?.model ?? "Not recorded"}</dd></div>
                        <div><dt>Installed</dt><dd>{dateOnly(machineProfile?.installedAt)}</dd></div>
                        <div><dt>Last diagnosed</dt><dd>{dateOnly(latestDiagnostic?.createdAt, "Never")}</dd></div>
                      </dl>
                    </Card>
                  </>
                ) : (
                  <Card><EmptyState title="Nothing selected" description="Choose a work order to see the machine, the issue and the checklist." /></Card>
                )}
              </div>
            </div>

            <div className="eng-split eng-split--even">
              <Card title="Inspection checklist" headerAction={<Badge tone="neutral">{checked.length}/{INSPECTION_CHECKS.length}</Badge>}>
                {!currentCase ? (
                  <p className="workspace-muted">Select a work order to load its checklist.</p>
                ) : (
                  <ul className="eng-checklist">
                    {INSPECTION_CHECKS.map((step, index) => (
                      <li key={step} className={checked.includes(index) ? "is-checked" : undefined}>
                        <input
                          type="checkbox"
                          id={`check-${index}`}
                          checked={checked.includes(index)}
                          onChange={() => toggleCheck(index)}
                        />
                        <label htmlFor={`check-${index}`}>
                          <span>Step {index + 1}</span>
                          <p>{step}</p>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card title="Record observations and repair" headerAction={<FileCheck2 size={18} aria-hidden="true" />}>
                {!currentCase ? (
                  <p className="workspace-muted">Select a work order to record your findings.</p>
                ) : (
                  <form className="stack" onSubmit={(event) => void submitCompletion(event)}>
                    <label className="field">
                      <span className="field__label">Observations from the inspection</span>
                      <textarea className="control workspace-textarea" value={draft.observations} onChange={(event) => setDraft((value) => ({ ...value, observations: event.target.value }))} rows={3} maxLength={8000} placeholder="What you saw, heard or measured, and how it compares with the model class." />
                    </label>
                    <div className="workspace-form-grid">
                      <Input label="Spare parts used" value={draft.parts} onChange={(event) => setDraft((value) => ({ ...value, parts: event.target.value }))} placeholder="e.g. Bearing 6205, 2 seals" />
                      <Input label="Labour" value={draft.labor} onChange={(event) => setDraft((value) => ({ ...value, labor: event.target.value }))} placeholder="e.g. 2 fitters, 3.5 hours" />
                    </div>
                    <label className="field">
                      <span className="field__label">Repair work performed</span>
                      <textarea className="control workspace-textarea" value={draft.repair} onChange={(event) => setDraft((value) => ({ ...value, repair: event.target.value }))} rows={3} maxLength={8000} placeholder="Describe the work that was done." />
                    </label>
                    <label className="field">
                      <span className="field__label">Supporting files</span>
                      <input className="control workspace-file-input" type="file" multiple onChange={selectFiles} />
                      <span className="field__hint">File names are written into the completion record. Binary upload is not enabled for work orders.</span>
                    </label>
                    {draft.attachments.length ? (
                      <p className="workspace-file-summary"><Paperclip size={15} aria-hidden="true" />{draft.attachments.join(", ")}</p>
                    ) : null}
                    <Select label="Outcome" value={draft.outcome} options={OUTCOMES.map((value) => ({ value, label: value }))} onChange={(event) => setDraft((value) => ({ ...value, outcome: event.target.value }))} hint="Resolved, monitoring, or unresolved work." />
                    <Button type="submit" loading={saving} disabled={!canWrite} leadingIcon={<FileCheck2 size={16} aria-hidden="true" />}>Submit completion</Button>
                    <p className="workspace-footnote">{OUTCOME_HINT}</p>
                  </form>
                )}
              </Card>
            </div>

            <Card title="Recently completed" headerAction={<Link className="workspace-text-link" to="/maintenance">Maintenance history</Link>}>
              {completed.length ? (
                <div className="workspace-card-grid workspace-card-grid--compact">
                  {completed.map((item) => (
                    <article className="workspace-history-card" key={item.id}>
                      <strong>{item.title}</strong>
                      <span>{scope.machines.find((entry) => entry.id === item.machineId)?.name ?? "Machine"} · {item.resolvedAt ? new Date(item.resolvedAt).toLocaleDateString() : "Date not recorded"}</span>
                      <small>{item.resolution ?? "No completion record saved"}</small>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="workspace-muted">Completed orders appear here with the repair you recorded.</p>
              )}
            </Card>
          </>
        )}
      </div>
    </ResponsiveContainer>
  );
}

function dateOnly(iso: string | null | undefined, fallback = "Not recorded"): string {
  if (!iso) return fallback;
  const value = new Date(iso);
  return Number.isFinite(value.getTime()) ? value.toLocaleDateString() : fallback;
}

function itemDetail(items: { id: string; detail: string }[], id: string): string | null {
  return items.find((item) => item.id === `wo-${id}`)?.detail ?? null;
}
