import { useEffect, useState } from "react";
import { Button, Card, Input } from "../ui";
import { useAnalyticsFilters } from "../../lib/analyticsFilters";
import { createSavedView, deleteSavedView, listSavedViews, type SavedView } from "../../lib/savedViews";

export function SavedViewsControl({ page }: { page: string }) {
  const filters = useAnalyticsFilters();
  const [views, setViews] = useState<SavedView[]>([]);
  const [name, setName] = useState("");
  const [annotation, setAnnotation] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setViews(await listSavedViews(page));
    } catch {
      setViews([]);
    }
  };

  useEffect(() => { void refresh(); }, [page]);

  const save = async () => {
    if (!name.trim()) return;
    const saved = await createSavedView({
      name: name.trim(),
      page,
      filters: {
        from: filters.from,
        to: filters.to,
        machineId: filters.machineId,
        line: filters.line,
        criticality: filters.criticality,
        faultClass: filters.faultClass,
      },
      annotations: annotation.trim() ? [annotation.trim()] : [],
    });
    setName("");
    setAnnotation("");
    setSelected(saved.id);
    await refresh();
  };

  const apply = (view: SavedView) => {
    const f = (view.filters ?? {}) as Record<string, string>;
    if (f.from) filters.setFrom(f.from);
    if (f.to) filters.setTo(f.to);
    filters.setMachineId(f.machineId ?? "");
    filters.setLine(f.line ?? "");
    filters.setCriticality(f.criticality ?? "");
    filters.setFaultClass(f.faultClass ?? "");
    setSelected(view.id);
  };

  const remove = async (id: string) => {
    await deleteSavedView(id);
    if (selected === id) setSelected(null);
    await refresh();
  };

  const selectedView = views.find((view) => view.id === selected);

  return (
    <Card title="Saved views">
      <div className="stack">
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <Input label="View name" value={name} onChange={(event) => setName(event.target.value)} />
          <Input label="Chart annotation" value={annotation} onChange={(event) => setAnnotation(event.target.value)} />
          <Button size="sm" onClick={() => void save()}>Save current view</Button>
        </div>
        {views.length ? (
          <ul className="workspace-record-list">
            {views.map((view) => (
              <li key={view.id}>
                <div>
                  <strong>{view.name}</strong>
                  <small>{Array.isArray(view.annotations) ? (view.annotations as string[]).join("; ") : ""}</small>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <Button size="sm" variant="secondary" onClick={() => apply(view)}>Apply</Button>
                  <Button size="sm" variant="ghost" onClick={() => void remove(view.id)}>Delete</Button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="workspace-muted">No saved views yet.</p>}
        {selectedView && Array.isArray(selectedView.annotations) && selectedView.annotations.length ? (
          <div className="rel-note">
            <strong>Annotations</strong>
            <p>{(selectedView.annotations as string[]).join("; ")}</p>
          </div>
        ) : null}
      </div>
    </Card>
  );
}