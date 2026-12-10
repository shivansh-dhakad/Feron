import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookMarked, MessageSquareText, Scale } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { EvidenceList } from "../components/engineer/EngineerPanels";
import { MechHeader, MechPanel } from "../components/engineer/Mech";
import { Badge, Button, EmptyState, ErrorState, LoadingIndicator, ResponsiveContainer, Select } from "../components/ui";
import { ApiClientError } from "../lib/api";
import { ASSISTANT_PROMPTS, evidenceFrom, prettyFault, confidenceLabel } from "../lib/engineer";
import { createInvestigation, runInvestigationQuery, type RunResult } from "../lib/investigation-client";
import { DiagnosticSchema, MachineSchema, getData } from "../lib/workspace";

const MachineListSchema = z.object({ items: z.array(MachineSchema) });
const DiagnosticListSchema = z.array(DiagnosticSchema);

export function AssistantPage() {
  const { activeOrganization, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canAsk = hasPermission("investigations:create");
  const orgId = activeOrganization?.organizationId;
  const machinesQuery = useQuery({
    queryKey: ["workspace", "machines", orgId],
    queryFn: ({ signal }) => getData("/machines?page=1&pageSize=100", MachineListSchema, signal),
  });
  const diagnosticsQuery = useQuery({
    queryKey: ["workspace", "diagnostics", orgId],
    queryFn: ({ signal }) => getData("/diagnostics", DiagnosticListSchema, signal),
  });
  const [machineId, setMachineId] = useState("");
  const [question, setQuestion] = useState("");
  const [includeModel, setIncludeModel] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);

  const machines = machinesQuery.data?.items.filter((machine) => !machine.archivedAt) ?? [];
  const options = machines.map((machine) => ({ value: machine.id, label: `${machine.name}${machine.location ? ` · ${machine.location}` : ""}` }));
  const machine = machines.find((item) => item.id === machineId);
  const latest = useMemo(
    () => (diagnosticsQuery.data ?? []).find((item) => item.machineId === machineId && item.status === "COMPLETED"),
    [diagnosticsQuery.data, machineId],
  );
  const evidence = (result?.evidence ?? []).map((item) => evidenceFrom(item));

  async function ask(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setResult(null);
    if (!machineId || question.trim().length < 3) {
      setError("Choose a machine and ask a question with at least three characters.");
      return;
    }
    setRunning(true);
    try {
      const modelNote = includeModel && latest?.faultClass
        ? ` Latest authorized model class: ${latest.faultClass}. Model confidence: ${latest.confidence ?? "not scored"}. Treat the class as a model output, not a confirmed fault.`
        : "";
      const created = await createInvestigation(machineId, question.trim());
      const response = await runInvestigationQuery(created.id, `${question.trim()}${modelNote}`);
      setResult(response);
      await queryClient.invalidateQueries({ queryKey: ["workspace", "investigations"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "The assistant could not complete this question.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <ResponsiveContainer size="wide">
      <MechHeader
        eyebrow="Evidence-backed answers"
        meta="Grounded retrieval · every claim tied to a source"
        title="AI maintenance assistant"
        description="Query equipment manuals, past repairs and optional model outputs. Every claim stays tied to a verifiable source."
      />
      <div className="mech-board">
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}
        <div className="mech-split mech-split--even">
          <MechPanel title="Ask about a machine" subtitle="Choose the machine context, then ask the question." actions={<MessageSquareText size={18} aria-hidden="true" />}>
            {canAsk ? (
              <form className="stack" onSubmit={(event) => void ask(event)}>
                {machinesQuery.isPending ? <LoadingIndicator label="Loading machines" /> : machinesQuery.isError ? (
                  <ErrorState title="Machines unavailable" description="Retry to load the machine list." action={<Button variant="secondary" onClick={() => void machinesQuery.refetch()}>Retry</Button>} />
                ) : (
                  <>
                    <Select label="Machine context" placeholder="Select a machine" value={machineId} options={options} onChange={(event) => setMachineId(event.target.value)} />
                    <label className="field">
                      <span className="field__label">Question</span>
                      <textarea className="control workspace-textarea" value={question} onChange={(event) => setQuestion(event.target.value)} rows={4} maxLength={4000} required placeholder="Ask what the manuals, repair history or latest model class can support…" />
                    </label>
                    <div className="mech-subhead">
                      <span className="mech-eyebrow">Suggested prompts</span>
                      <div className="eng-prompts" role="group" aria-label="Example questions">
                        {ASSISTANT_PROMPTS.map((prompt) => (
                          <Button key={prompt} size="sm" variant="secondary" onClick={() => setQuestion(prompt)}>{prompt}</Button>
                        ))}
                      </div>
                    </div>
                    <label className="eng-checkline">
                      <input type="checkbox" checked={includeModel} onChange={(event) => setIncludeModel(event.target.checked)} />
                      <span>Include latest model class when available (sent as classifier output, not a confirmed fault).</span>
                    </label>
                    {latest && includeModel ? (
                      <p className="mech-note mech-note--warning">
                        Latest class for {machine?.name ?? "this machine"}: {prettyFault(latest.faultClass)}. Model confidence {confidenceLabel(latest.confidence)}. This is not a diagnosis.
                      </p>
                    ) : null}
                    <Button type="submit" loading={running} disabled={!machineId || question.trim().length < 3}>
                      {running ? "Retrieving cited evidence…" : "Ask with evidence"}
                    </Button>
                    {running ? <div className="workspace-progress" role="status"><span className="workspace-progress__track"><span /></span><span>Searching manuals, procedures and maintenance history.</span></div> : null}
                  </>
                )}
              </form>
            ) : <EmptyState title="Assistant permission required" description="Your role cannot start an evidence search." />}
          </MechPanel>

          <MechPanel
            title="Answer & cited sources"
            subtitle="No unverified claims"
            actions={result ? <Badge tone={result.abstained ? "warning" : "info"}>{result.abstained ? "Insufficient evidence" : "Cited answer"}</Badge> : <span className="mech-eyebrow">Grounded retrieval</span>}
            className="mech-answer-card"
          >
            <div className="mech-note mech-note--accent">
              <strong className="mech-note__title"><BookMarked size={14} aria-hidden="true" /> Citation rules</strong>
              <ul>
                <li>Every technical claim cites the exact manual, section and passage excerpt.</li>
                <li>Historical repair records and model predictions stay clearly separated and labelled.</li>
                <li>If the knowledge library lacks supporting evidence, the assistant states the gap instead of guessing.</li>
              </ul>
            </div>

            {result ? (
              <div className="stack">
                <p>{result.summary}</p>
                {result.predictedFault ? <p className="workspace-muted">Model class mentioned in this run: {prettyFault(result.predictedFault)}. Kept separate from any confirmed fault.</p> : null}
                {result.limitations.length ? <p className="mech-note">{result.limitations.join(" ")}</p> : null}
                <h3 className="workspace-subtitle">Evidence</h3>
                <EvidenceList items={evidence} abstained={result.abstained && evidence.length === 0} />
                {result.missingInformation.length ? (
                  <div>
                    <h3 className="workspace-subtitle">Still missing</h3>
                    <ul className="workspace-bullet-list">{result.missingInformation.map((item) => <li key={item}><span>{item}</span></li>)}</ul>
                  </div>
                ) : null}
                <p className="mech-note mech-note--warning">
                  Answers provide engineering guidance only. A qualified engineer confirms the root fault after physical inspection.
                </p>
              </div>
            ) : (
              <div className="stack">
                <p className="workspace-muted">Each technical claim names the document, the page or section, a short excerpt, a link when one exists, and whether it comes from a manual, a historical record or model output.</p>
                <p className="mech-note mech-note--warning">
                  Answers provide engineering guidance only. A qualified engineer confirms the root fault after physical inspection.
                </p>
              </div>
            )}
          </MechPanel>
        </div>

        <p className="workspace-footnote"><Scale size={14} aria-hidden="true" />An answer is guidance. A qualified engineer confirms the fault after inspection, and that confirmed fault is saved with the maintenance case.</p>
      </div>
    </ResponsiveContainer>
  );
}
