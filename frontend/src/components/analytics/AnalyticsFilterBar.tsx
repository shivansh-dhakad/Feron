import { Input, Select } from "../ui";
import { useAnalyticsFilters } from "../../lib/analyticsFilters";

export function AnalyticsFilterBar({ machines, lines, faultClasses }: {
  machines?: { id: string; name: string }[];
  lines?: string[];
  faultClasses?: string[];
}) {
  const filters = useAnalyticsFilters();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="admin-toolbar" aria-label="Analytics filters">
      <Input label="From" type="date" value={filters.from} max={filters.to} onChange={(event) => filters.setFrom(event.target.value)} />
      <Input label="To" type="date" value={filters.to} min={filters.from} max={today} onChange={(event) => filters.setTo(event.target.value)} />
      <Select
        label="Machine"
        value={filters.machineId}
        placeholder="All machines"
        options={(machines ?? []).map((machine) => ({ value: machine.id, label: machine.name }))}
        onChange={(event) => filters.setMachineId(event.target.value)}
      />
      <Select
        label="Line / location"
        value={filters.line}
        placeholder="All lines"
        options={(lines ?? []).map((value) => ({ value, label: value }))}
        onChange={(event) => filters.setLine(event.target.value)}
      />
      <Select
        label="Criticality"
        value={filters.criticality}
        options={[{ value: "", label: "All levels" }, ...[5, 4, 3, 2, 1].map((value) => ({ value: String(value), label: `${value} / 5` }))]}
        onChange={(event) => filters.setCriticality(event.target.value)}
      />
      <Select
        label="Fault class"
        value={filters.faultClass}
        options={[{ value: "", label: "All classes" }, ...(faultClasses ?? []).map((value) => ({ value, label: value.replaceAll("_", " ") }))]}
        onChange={(event) => filters.setFaultClass(event.target.value)}
      />
      <button type="button" className="btn btn--ghost btn--sm" onClick={filters.reset}>Reset filters</button>
    </div>
  );
}