import { useQuery } from "@tanstack/react-query";
import { Download, PlayCircle, Search, Wrench } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { Badge, Button, Card, Drawer, EmptyState, ErrorState, LoadingIndicator } from "../ui";
import { getData, postData } from "../../lib/workspace";
import { useAuth } from "../../auth/AuthProvider";

const HistorySchema = z.object({
  machineId: z.string(),
  uploads: z.array(z.any()).default([]),
  diagnostics: z.array(z.any()).default([]),
  maintenanceCases: z.array(z.any()).default([]),
  investigations: z.array(z.any()).default([]),
}).passthrough();

export function MachineDrawer({ open, machineId, onClose, riskItem }: {
  open: boolean;
  machineId: string | null;
  onClose: () => void;
  riskItem?: any;
}) {
  const navigate = useNavigate();
  const { activeOrganization } = useAuth();
  const orgId = activeOrganization?.organizationId;
  const query = useQuery({
    queryKey: ["machine-history", orgId, machineId],
    enabled: open && Boolean(machineId),
    queryFn: ({ signal }) => getData(`/machines/${machineId}/history`, HistorySchema, signal),
  });
  const [starting, setStarting] = useState(false);

  const diagnostics = useMemo(() => (query.data?.diagnostics ?? []).slice().sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()), [query.data]);
  const cases = query.data?.maintenanceCases ?? [];
  const confidenceSeries = diagnostics.filter((item: any) => item.status === "COMPLETED" && typeof item.confidence === "number");

  const exportCsv = () => {
    if (!diagnostics.length) return;
    const rows = diagnostics.map((item: any) => ({
      created_at: item.createdAt,
      status: item.status,
      fault_class: item.faultClass ?? "",
      confidence: item.confidence ?? "",
    }));
    const headers = Object.keys(rows[0] as Record<string, unknown>);
    const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [headers.join(","), ...rows.map((row) => headers.map((header) => escape((row as Record<string, unknown>)[header])).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `machine-${machineId}-diagnostics.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const startInvestigation = async () => {
    if (!machineId) return;
    setStarting(true);
    try {
      const created = await postData("/investigations", z.object({ id: z.string() }).passthrough(), {
        machineId,
        title: `Investigation for machine ${machineId}`,
      });
      navigate(`/investigations/${created.id}`);
      onClose();
    } catch {
      navigate(`/investigations`);
    } finally {
      setStarting(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} title="Machine detail" side="right">
      {!machineId ? null : query.isPending ? (
        <LoadingIndicator label="Loading machine history" />
      ) : query.isError ? (
        <ErrorState title="Machine history unavailable" description="Records could not be loaded." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} />
      ) : (
        <div className="stack">
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <Button variant="primary" leadingIcon={<PlayCircle size={16} aria-hidden="true" />} onClick={() => { navigate(`/diagnostics?machine=${machineId}`); onClose(); }}>Run diagnostic</Button>
            <Button variant="secondary" leadingIcon={<Search size={16} aria-hidden="true" />} disabled={starting} onClick={() => void startInvestigation()}>{starting ? "Starting…" : "Start investigation"}</Button>
            <Button variant="ghost" leadingIcon={<Download size={16} aria-hidden="true" />} onClick={exportCsv}>Export CSV</Button>
          </div>

          {riskItem ? (
            <Card title="Risk basis">
              <p><strong>Score:</strong> {riskItem.riskScore}</p>
              <p>{riskItem.basis}</p>
              <p><strong>Latest prediction:</strong> {riskItem.latestFault?.replaceAll("_", " ") ?? "Not recorded"}</p>
            </Card>
          ) : null}

          <Card title="Prediction timeline">
            {diagnostics.length ? (
              <ul className="workspace-record-list">
                {diagnostics.slice().reverse().map((item: any) => (
                  <li key={item.id}>
                    <div>
                      <strong>{item.faultClass?.replaceAll("_", " ") ?? item.status}</strong>
                      <small>{new Date(item.createdAt).toLocaleString()} · {item.status}</small>
                    </div>
                    <span>{typeof item.confidence === "number" ? item.confidence.toFixed(2) : "—"}</span>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No predictions" description="Run a diagnostic to populate this timeline." />}
          </Card>

          <Card title="Confidence trend">
            {confidenceSeries.length ? (
              <ul className="workspace-record-list">
                {confidenceSeries.map((item: any) => (
                  <li key={item.id}>
                    <div><strong>{new Date(item.createdAt).toLocaleDateString()}</strong><small>{item.faultClass?.replaceAll("_", " ")}</small></div>
                    <span>{item.confidence.toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No confidence values" description="Completed predictions with a stored score appear here." />}
          </Card>

          <Card title="Maintenance cases">
            {cases.length ? (
              <ul className="workspace-record-list">
                {cases.map((item: any) => (
                  <li key={item.id}>
                    <div><strong>{item.title}</strong><small>{item.status} · {item.occurredAt ? new Date(item.occurredAt).toLocaleDateString() : "No date"}</small></div>
                    <span>{item.resolution ?? "Open"}</span>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No cases" description="Recorded cases appear here." />}
          </Card>
        </div>
      )}
    </Drawer>
  );
}