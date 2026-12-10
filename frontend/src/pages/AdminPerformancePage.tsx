import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer as ChartContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, FileText, Printer } from "lucide-react";
import { Badge, Button, Card, EmptyState, LoadingIndicator, PageHeader, ResponsiveContainer } from "../components/ui";
import {
  areaOf,
  assetProfile,
  downloadCsv,
  downtimeRecords,
  formatDate,
  formatHours,
  formatPercent,
  plantMetrics,
  pretty,
  useAdminWorkspace,
  workOrderRows,
  WINDOW_DAYS,
} from "../lib/admin";

export function AdminPerformancePage() {
  const workspace = useAdminWorkspace();

  const machines = workspace.machines.data?.items ?? [];
  const diagnostics = workspace.diagnostics.data ?? [];
  const cases = workspace.cases.data ?? [];
  const members = workspace.members.data ?? [];

  const metrics = useMemo(() => plantMetrics(machines, diagnostics, cases), [machines, diagnostics, cases]);
  const orders = useMemo(
    () => workOrderRows(machines, cases, diagnostics, (id) => members.find((member) => member.userId === id)?.fullName ?? "Engineer"),
    [machines, cases, diagnostics, members],
  );

  const machineRows = useMemo(() => {
    const records = downtimeRecords(cases);
    const machineById = new Map(machines.map((machine) => [machine.id, machine]));
    const grouped = new Map<string, { hours: number; incidents: number }>();
    for (const record of records) {
      const current = grouped.get(record.machineId) ?? { hours: 0, incidents: 0 };
      current.hours += record.hours;
      current.incidents += 1;
      grouped.set(record.machineId, current);
    }
    return [...grouped.entries()]
      .map(([machineId, value]) => {
        const machine = machineById.get(machineId);
        return {
          machineId,
          name: machine?.name ?? "Unknown asset",
          area: machine ? areaOf(machine) : "Unassigned area",
          criticality: machine?.criticality ?? 0,
          hours: value.hours,
          incidents: value.incidents,
          averageHours: value.hours / value.incidents,
        };
      })
      .sort((a, b) => b.hours - a.hours);
  }, [cases, machines]);

  const areaRows = useMemo(() => {
    const grouped = new Map<string, { hours: number; incidents: number; assets: Set<string> }>();
    for (const row of machineRows) {
      const current = grouped.get(row.area) ?? { hours: 0, incidents: 0, assets: new Set<string>() };
      current.hours += row.hours;
      current.incidents += row.incidents;
      current.assets.add(row.machineId);
      grouped.set(row.area, current);
    }
    return [...grouped.entries()]
      .map(([area, value]) => ({ area, hours: value.hours, incidents: value.incidents, assets: value.assets.size }))
      .sort((a, b) => b.hours - a.hours);
  }, [machineRows]);

  const maintenanceMix = useMemo(() => {
    const corrective = orders.filter((order) => order.corrective).length;
    const planned = orders.length - corrective;
    return [
      { label: "Corrective (linked diagnostic)", count: corrective },
      { label: "Without linked diagnostic", count: planned },
    ];
  }, [orders]);

  function exportAssets() {
    downloadCsv("feron-asset-register", [
      ["Asset", "Plant ID", "Category", "Department", "Production line", "Location", "Criticality", "Lifecycle", "Responsible engineer", "Manufacturer", "Model"],
      ...machines.filter((machine) => !machine.archivedAt).map((machine) => {
        const profile = assetProfile(machine);
        return [
          machine.name,
          machine.externalId ?? "",
          pretty(machine.category),
          profile.department,
          profile.productionLine,
          machine.location ?? "",
          machine.criticality ?? "",
          pretty(profile.lifecycle),
          profile.ownerUserId ? members.find((member) => member.userId === profile.ownerUserId)?.fullName ?? "" : "Unassigned",
          machine.manufacturer ?? "",
          machine.model ?? "",
        ];
      }),
    ]);
  }

  function exportDowntime() {
    downloadCsv("feron-downtime", [
      ["Asset", "Area", "Incidents", "Downtime hours", "Average repair hours", "Criticality"],
      ...machineRows.map((row) => [row.name, row.area, row.incidents, row.hours.toFixed(2), row.averageHours.toFixed(2), row.criticality]),
    ]);
  }

  function exportWorkOrders() {
    downloadCsv("feron-work-orders", [
      ["Work order", "Asset", "Status", "Accountable engineer", "Opened", "Age days", "Overdue", "Priority", "Corrective"],
      ...orders.map((order) => [
        order.title,
        order.machineName,
        order.status,
        order.ownerName,
        formatDate(order.openedAt),
        Math.floor(order.ageDays),
        order.overdue ? "Yes" : "No",
        order.priority,
        order.corrective ? "Yes" : "No",
      ]),
    ]);
  }

  const mixMax = Math.max(...maintenanceMix.map((item) => item.count), 1);

  return (
    <ResponsiveContainer size="wide" className="admin-board">
      <PageHeader
        eyebrow="Reports & operational performance"
        title="Plant performance"
        description="Availability, reliability and downtime derived from recorded incidents and repairs. Export the figures your reliability reviews need."
        actions={
          <div className="row">
            <Button variant="secondary" leadingIcon={<Download size={16} aria-hidden="true" />} onClick={exportDowntime}>
              Downtime CSV
            </Button>
            <Button variant="secondary" leadingIcon={<FileText size={16} aria-hidden="true" />} onClick={exportAssets}>
              Asset CSV
            </Button>
            <Button variant="ghost" leadingIcon={<Printer size={15} aria-hidden="true" />} onClick={() => window.print()}>
              Print
            </Button>
          </div>
        }
      />

      <div className="stack">
        {workspace.isPending ? <LoadingIndicator label="Calculating plant performance" /> : null}

        <section className="admin-kpis" aria-label="Reliability indicators">
          <article className="admin-kpi">
            <p className="admin-kpi__label">Equipment availability</p>
            <p className="admin-kpi__value">{formatPercent(metrics.availabilityPct)}</p>
            <p className="admin-kpi__note">{WINDOW_DAYS}-day window, recorded downtime</p>
          </article>
          <article className="admin-kpi">
            <p className="admin-kpi__label">MTBF</p>
            <p className="admin-kpi__value">{formatHours(metrics.mtbfHours)}</p>
            <p className="admin-kpi__note">Mean time between recorded failures</p>
          </article>
          <article className="admin-kpi">
            <p className="admin-kpi__label">MTTR</p>
            <p className="admin-kpi__value">{formatHours(metrics.mttrHours)}</p>
            <p className="admin-kpi__note">Mean time to repair, resolved jobs</p>
          </article>
          <article className="admin-kpi">
            <p className="admin-kpi__label">Downtime</p>
            <p className="admin-kpi__value">{formatHours(metrics.downtimeHours)}</p>
            <p className="admin-kpi__note">{metrics.incidents} recorded incidents</p>
          </article>
        </section>

        <Card
          title="Downtime by asset"
          headerAction={<Button size="sm" variant="ghost" leadingIcon={<Download size={14} aria-hidden="true" />} onClick={exportDowntime}>Export</Button>}
        >
          {machineRows.length ? (
            <div className="workspace-table-desktop">
              <table className="schema-table">
                <thead>
                  <tr>
                    <th scope="col">Asset</th>
                    <th scope="col">Area</th>
                    <th scope="col">Incidents</th>
                    <th scope="col">Downtime</th>
                    <th scope="col">Average repair</th>
                    <th scope="col">Criticality</th>
                  </tr>
                </thead>
                <tbody>
                  {machineRows.map((row) => (
                    <tr key={row.machineId}>
                      <td><strong>{row.name}</strong></td>
                      <td>{row.area}</td>
                      <td>{row.incidents}</td>
                      <td>{formatHours(row.hours)}</td>
                      <td>{formatHours(row.averageHours)}</td>
                      <td>{row.criticality || "—"} / 5</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No downtime recorded"
              description="Work orders with an incident date and repair time produce downtime and MTTR figures."
            />
          )}
        </Card>

        <div className="grid grid--2">
          <Card title="Downtime by department / line">
            {areaRows.length ? (
              <div className="admin-meter">
                {areaRows.map((row) => {
                  const max = Math.max(...areaRows.map((item) => item.hours), 1);
                  return (
                    <div className="admin-meter__row" key={row.area}>
                      <span>{row.area}</span>
                      <span className="admin-meter__track">
                        <span className="admin-meter__fill admin-meter__fill--warning" style={{ width: `${(row.hours / max) * 100}%` }} />
                      </span>
                      <span className="admin-meter__value">{formatHours(row.hours)} · {row.incidents} jobs</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState title="No departmental downtime" description="Assign departments to assets and record repairs to compare areas." />
            )}
          </Card>

          <Card title="Corrective work mix">
            {orders.length ? (
              <div className="stack">
                <div className="workspace-chart">
                  <ChartContainer width="100%" height="100%">
                    <BarChart data={maintenanceMix} layout="vertical" margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
                      <CartesianGrid stroke="var(--color-border)" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                      <YAxis type="category" dataKey="label" width={190} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                      <Tooltip
                        cursor={{ fill: "var(--color-bg)" }}
                        contentStyle={{ background: "var(--color-surface)", border: "1px solid var(--color-border-strong)", borderRadius: 8 }}
                      />
                      <Bar dataKey="count" name="Work orders" fill="var(--color-accent)" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ChartContainer>
                </div>
                <ul className="dash-legend">
                  {maintenanceMix.map((item) => (
                    <li key={item.label}>
                      {item.label}
                      <strong>{item.count}</strong>
                      <span className="workspace-muted">({Math.round((item.count / mixMax) * 100)}%)</span>
                    </li>
                  ))}
                </ul>
                <p className="workspace-muted">
                  Jobs linked to a diagnostic are counted as corrective. Jobs without a linked diagnostic are treated as
                  planned work. FERON does not yet capture an explicit preventive/corrective flag.
                </p>
              </div>
            ) : (
              <EmptyState title="No work orders recorded" description="Work orders are the source of maintenance mix reporting." />
            )}
          </Card>
        </div>

        <div className="grid grid--2">
          <Card title="Maintenance cost trend">
            <EmptyState
              title="No cost data captured"
              description="Maintenance cases in FERON do not yet record labour, parts or contractor cost, so no cost trend is invented. Add a cost field to the maintenance case model to enable this report."
            />
          </Card>

          <Card title="Work order export">
            <div className="stack">
              <p>
                The work-order export includes status, accountable engineer, age, overdue state and priority for every
                recorded job. It downloads as CSV in your browser and is never uploaded elsewhere.
              </p>
              <div className="row">
                <Button variant="secondary" leadingIcon={<Download size={16} aria-hidden="true" />} onClick={exportWorkOrders}>
                  Work orders CSV
                </Button>
                <Button variant="ghost" leadingIcon={<Download size={16} aria-hidden="true" />} onClick={exportAssets}>
                  Assets CSV
                </Button>
              </div>
              <p className="workspace-muted">
                Availability, MTBF and MTTR are derived from incident timestamps and {WINDOW_DAYS}-day asset operating
                capacity. They are labelled as derived, not metered.
              </p>
              <Badge tone="info">{orders.length} work orders in scope</Badge>
            </div>
          </Card>
        </div>

        <p className="workspace-footnote">
          <FileText size={14} aria-hidden="true" />
          Exports contain live organization records only. Reports are computed in the browser from the API responses shown on
          this page.
        </p>
      </div>
    </ResponsiveContainer>
  );
}
