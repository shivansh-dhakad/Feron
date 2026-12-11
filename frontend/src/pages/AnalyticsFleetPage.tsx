import { useMemo, useState } from "react";
import { ArrowUpDown } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import { AnalyticsFilterBar } from "../components/analytics/AnalyticsFilterBar";
import { MachineDrawer } from "../components/analytics/MachineDrawer";
import { useReliabilityData } from "../lib/useReliabilityData";

type SortKey = "name" | "riskScore" | "flaggedTotal" | "cases";

export function AnalyticsFleetPage() {
  const { filters, query, data } = useReliabilityData();
  const [sortKey, setSortKey] = useState<SortKey>("riskScore");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [selected, setSelected] = useState<string[]>([]);
  const [drawerMachine, setDrawerMachine] = useState<string | null>(null);

  const casesByMachine = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of data?.patterns.byMachine ?? []) map.set(item.machineId, item.cases);
    return map;
  }, [data]);

  const rows = useMemo(() => {
    const items = (data?.risk.items ?? []).map((item) => ({
      ...item,
      cases: casesByMachine.get(item.machineId) ?? 0,
    }));
    const sorted = [...items].sort((a, b) => {
      const left = sortKey === "name" ? a.name : a[sortKey];
      const right = sortKey === "name" ? b.name : b[sortKey];
      if (left < right) return sortDir === "asc" ? -1 : 1;
      if (left > right) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [data, sortKey, sortDir, casesByMachine]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const toggleSelect = (id: string) => {
    setSelected((previous) => {
      if (previous.includes(id)) return previous.filter((value) => value !== id);
      if (previous.length >= 3) return previous;
      return [...previous, id];
    });
  };

  const selectedRows = rows.filter((row) => selected.includes(row.machineId));
  const machines = data?.filters.options.machines ?? [];
  const lines = data?.filters.options.lines ?? [];
  const faultClasses = data?.filters.options.faultClasses ?? [];

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Fleet explorer" title="Machine risk explorer" description="Sortable fleet risk ranking with side-by-side comparison for up to three machines." />
      <AnalyticsFilterBar machines={machines} lines={lines} faultClasses={faultClasses} />
      {query.isPending ? (
        <LoadingIndicator label="Loading fleet data" />
      ) : query.isError ? (
        <Card><ErrorState title="Fleet data unavailable" description="Organization records could not be loaded." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /></Card>
      ) : !data ? (
        <Card><EmptyState title="No fleet data" description="Run diagnostics to populate risk ranking." /></Card>
      ) : (
        <div className="stack">
          <Card title="Machine comparison" headerAction={<span className="rel-row__value">{selectedRows.length} / 3 selected</span>}>
            {selectedRows.length ? (
              <div className="workspace-table-desktop">
                <table className="rel-table">
                  <thead><tr><th>Machine</th><th>Score</th><th>Flags</th><th>Cases</th><th>Latest prediction</th><th>Criticality</th></tr></thead>
                  <tbody>
                    {selectedRows.map((row) => (
                      <tr key={row.machineId}>
                        <td>{row.name}</td>
                        <td><Badge tone={row.riskScore >= 75 ? "danger" : row.riskScore >= 40 ? "warning" : "neutral"}>{row.riskScore}</Badge></td>
                        <td>{row.flaggedTotal}</td>
                        <td>{row.cases}</td>
                        <td>{row.latestFault?.replaceAll("_", " ") ?? "Not recorded"}</td>
                        <td>{row.criticality}/5</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="workspace-muted">Select up to three machines from the table below to compare flags and cases.</p>}
          </Card>

          <Card title="Risk ranking" headerAction={<span className="rel-row__value">{rows.length} ranked machines</span>}>
            {rows.length ? (
              <div className="rel-scroll">
                <div className="workspace-table-desktop">
                  <table className="rel-table">
                    <thead>
                      <tr>
                        <th>Select</th>
                        <th><button type="button" onClick={() => toggleSort("name")}>Machine <ArrowUpDown size={12} aria-hidden="true" /></button></th>
                        <th>Line</th>
                        <th><button type="button" onClick={() => toggleSort("riskScore")}>Score <ArrowUpDown size={12} aria-hidden="true" /></button></th>
                        <th><button type="button" onClick={() => toggleSort("flaggedTotal")}>Flags <ArrowUpDown size={12} aria-hidden="true" /></button></th>
                        <th><button type="button" onClick={() => toggleSort("cases")}>Cases <ArrowUpDown size={12} aria-hidden="true" /></button></th>
                        <th>Last diagnosed</th>
                        <th>Basis</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.machineId} onClick={() => setDrawerMachine(row.machineId)} style={{ cursor: "pointer" }}>
                          <td onClick={(event) => event.stopPropagation()}>
                            <input type="checkbox" checked={selected.includes(row.machineId)} onChange={() => toggleSelect(row.machineId)} aria-label={`Select ${row.name}`} />
                          </td>
                          <td>{row.name}</td>
                          <td>{row.line}</td>
                          <td><Badge tone={row.riskScore >= 75 ? "danger" : row.riskScore >= 40 ? "warning" : "neutral"}>{row.riskScore}</Badge></td>
                          <td>{row.flaggedTotal}</td>
                          <td>{row.cases}</td>
                          <td>{row.latestFlaggedAt ? new Date(row.latestFlaggedAt).toLocaleDateString() : "—"}</td>
                          <td>{row.basis}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="workspace-mobile-list">
                  {rows.map((row) => (
                    <div key={row.machineId} className="workspace-mobile-card" onClick={() => setDrawerMachine(row.machineId)}>
                      <div className="row"><strong>{row.name}</strong><Badge tone={row.riskScore >= 75 ? "danger" : row.riskScore >= 40 ? "warning" : "neutral"}>{row.riskScore}</Badge></div>
                      <span>{row.line} · {row.flaggedTotal} flags · {row.cases} cases</span>
                      <small>{row.basis}</small>
                    </div>
                  ))}
                </div>
              </div>
            ) : <EmptyState title="No machines to rank" description="Risk ranking needs completed diagnostics or maintenance records." />}
          </Card>
        </div>
      )}
      <MachineDrawer open={Boolean(drawerMachine)} machineId={drawerMachine} onClose={() => setDrawerMachine(null)} riskItem={data?.risk.items.find((item) => item.machineId === drawerMachine)} />
    </ResponsiveContainer>
  );
}
