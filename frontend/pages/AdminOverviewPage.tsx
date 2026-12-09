import { useMemo } from "react";
import { Activity, AlertTriangle, ClipboardList, Gauge, RefreshCw, ShieldCheck, Wrench } from "lucide-react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer as ChartContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer, Skeleton } from "../components/ui";
import {
  activityTimeline,
  areaHealthRows,
  assetProfile,
  downtimeTrend,
  formatDateTime,
  formatHours,
  formatPercent,
  healthIndex,
  healthOf,
  modelStats,
  plantMetrics,
  pretty,
  teamRows,
  useAdminWorkspace,
  workOrderRows,
  OVERDUE_DAYS,
  WINDOW_DAYS,
} from "../lib/admin";

const CONDITION_COLORS = [
  { key: "healthy", label: "Healthy", color: "var(--color-success)" },
  { key: "attention", label: "Attention required", color: "var(--color-warning)" },
  { key: "notAssessed", label: "Not assessed", color: "var(--color-border-strong)" },
] as const;

export function AdminOverviewPage() {
  const { activeOrganization } = useAuth();
  const workspace = useAdminWorkspace();

  const machines = workspace.machines.data?.items ?? [];
  const diagnostics = workspace.diagnostics.data ?? [];
  const cases = workspace.cases.data ?? [];
  const investigations = workspace.investigations.data?.items ?? [];
  const documents = workspace.documents.data?.items ?? [];
  const members = workspace.members.data ?? [];
  const logs = workspace.audit.data ?? [];

  const memberById = useMemo(() => new Map(members.map((member) => [member.userId, member])), [members]);
  const index = useMemo(() => healthIndex(diagnostics), [diagnostics]);
  const metrics = useMemo(() => plantMetrics(machines, diagnostics, cases), [machines, diagnostics, cases]);
  const timeline = useMemo(
    () => activityTimeline({ diagnostics, cases, investigations, documents, machines }),
    [diagnostics, cases, investigations, documents, machines],
  );
  const trend = useMemo(() => downtimeTrend(cases), [cases]);
  const areas = useMemo(() => areaHealthRows(machines, index), [machines, index]);
  const orders = useMemo(
    () => workOrderRows(machines, cases, diagnostics, (id) => memberById.get(id)?.fullName ?? "Engineer"),
    [machines, cases, diagnostics, memberById],
  );
  const team = useMemo(() => teamRows(members, machines, cases, logs), [members, machines, cases, logs]);
  const models = useMemo(() => modelStats(diagnostics), [diagnostics]);

  /** Assets whose latest completed diagnostic was flagged, highest criticality first. */
  const criticalAssets = useMemo(
    () =>
      machines
        .filter((machine) => !machine.archivedAt && healthOf(machine.id, index) === "attention")
        .sort((a, b) => (b.criticality ?? 0) - (a.criticality ?? 0) || a.name.localeCompare(b.name))
        .slice(0, 5),
    [machines, index],
  );

  const overdueOrders = orders.filter((order) => order.overdue);
  const awaitingReview = investigations.filter((item) => item.status === "AWAITING_REVIEW");

  const distribution = CONDITION_COLORS.map((condition) => ({
    label: condition.label,
    count: metrics[condition.key],
    color: condition.color,
  }));

  if (workspace.isPending) {
    return (
      <ResponsiveContainer size="wide">
        <PageHeader eyebrow="Administration" title="Factory operations command center" description="Loading live organization records." />
        <div aria-busy="true">
          <LoadingIndicator label="Loading plant operations" />
          <div className="admin-kpis" style={{ marginTop: "var(--space-4)" }}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height="6rem" />
            ))}
          </div>
        </div>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer size="wide">
      <PageHeader
        eyebrow={activeOrganization?.organizationName ?? "Administration"}
        title="Factory operations command center"
        description="One screen of answers for the plant administrator: what is running, what needs attention, and who owns the work."
        actions={
          <div className="row">
            <Button variant="secondary" leadingIcon={<RefreshCw size={16} aria-hidden="true" />} onClick={workspace.refresh}>
              Refresh data
            </Button>
            <Link className="btn btn--primary" to="/admin/system">
              System health center
            </Link>
          </div>
        }
      />

      <div className="stack">
        {workspace.hasError ? (
          <Card>
            <ErrorState
              title="Operations data unavailable"
              description="Machine, diagnostic or work-order records could not be loaded. The command center never shows placeholder figures."
              action={<Button variant="secondary" onClick={workspace.refresh}>Retry</Button>}
            />
          </Card>
        ) : null}

        <section aria-label="Operations overview" className="admin-kpis">
          <article className="admin-kpi">
            <p className="admin-kpi__label">Total assets</p>
            <p className="admin-kpi__value">{metrics.total}</p>
            <p className="admin-kpi__note">Active machine records</p>
          </article>
          <article className="admin-kpi">
            <p className="admin-kpi__label">Operational</p>
            <p className="admin-kpi__value">{metrics.healthy}</p>
            <p className="admin-kpi__note">Latest diagnostic healthy</p>
          </article>
          <article className={`admin-kpi${metrics.attention ? " is-warning" : ""}`}>
            <p className="admin-kpi__label">Attention required</p>
            <p className="admin-kpi__value">{metrics.attention}</p>
            <p className="admin-kpi__note">{metrics.notAssessed} not assessed</p>
          </article>
          <article className={`admin-kpi${overdueOrders.length ? " is-danger" : ""}`}>
            <p className="admin-kpi__label">Open work orders</p>
            <p className="admin-kpi__value">{metrics.openOrders}</p>
            <p className="admin-kpi__note">{metrics.overdueOrders} overdue</p>
          </article>
          <article className="admin-kpi">
            <p className="admin-kpi__label">Recorded downtime</p>
            <p className="admin-kpi__value">{formatHours(metrics.downtimeHours)}</p>
            <p className="admin-kpi__note">Last {WINDOW_DAYS} days of incidents</p>
          </article>
          <article className="admin-kpi">
            <p className="admin-kpi__label">Availability</p>
            <p className="admin-kpi__value">{formatPercent(metrics.availabilityPct)}</p>
            <p className="admin-kpi__note">Derived from recorded downtime</p>
          </article>
        </section>

        <div className="grid grid--2">
          <Card title="Asset health distribution">
            {metrics.total ? (
              <div className="stack">
                <div className="workspace-chart">
                  <ChartContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={distribution}
                      margin={{ top: 4, right: 16, bottom: 4, left: 8 }}
                    >
                      <CartesianGrid stroke="var(--color-border)" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={136}
                        tick={{ fill: "var(--color-text-muted)", fontSize: 12 }}
                      />
                      <Tooltip
                        cursor={{ fill: "var(--color-bg)" }}
                        contentStyle={{
                          background: "var(--color-surface)",
                          border: "1px solid var(--color-border-strong)",
                          borderRadius: 8,
                        }}
                      />
                      <Bar dataKey="count" name="Assets" radius={[0, 4, 4, 0]}>
                        {distribution.map((entry) => (
                          <Cell key={entry.label} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ChartContainer>
                </div>
                <ul className="dash-legend">
                  {distribution.map((entry) => (
                    <li key={entry.label}>
                      <span className="dash-legend__dot" style={{ background: entry.color }} aria-hidden="true" />
                      {entry.label}
                      <strong>{entry.count}</strong>
                    </li>
                  ))}
                </ul>
                <p className="workspace-muted">
                  Based on each asset&rsquo;s latest completed diagnostic. A flagged asset needs an engineer&rsquo;s look; it is
                  not a confirmed fault.
                </p>
              </div>
            ) : (
              <EmptyState
                title="No assets registered"
                description="Register the first machine to start measuring plant health."
                action={<Link className="btn btn--secondary" to="/admin/assets">Open asset register</Link>}
              />
            )}
          </Card>

          <Card title="Critical alerts and unresolved issues">
            {criticalAssets.length || overdueOrders.length || awaitingReview.length ? (
              <div className="stack">
                <ul className="dash-list">
                  {criticalAssets.map((machine) => (
                    <li key={machine.id}>
                      <Link to={`/machines/${machine.id}`} className="dash-list__row">
                        <span className="dash-list__main">
                          <strong>{machine.name}</strong>
                          <small>
                            Criticality {machine.criticality ?? "—"}/5 · {assetProfile(machine).department || "No department"}
                          </small>
                        </span>
                        <Badge tone="warning">Flagged</Badge>
                      </Link>
                    </li>
                  ))}
                  {overdueOrders.slice(0, 3).map((order) => (
                    <li key={order.id}>
                      <Link to="/admin/work-orders" className="dash-list__row">
                        <span className="dash-list__main">
                          <strong>{order.title}</strong>
                          <small>{order.machineName} · {Math.floor(order.ageDays)} days open</small>
                        </span>
                        <Badge tone="danger">Overdue</Badge>
                      </Link>
                    </li>
                  ))}
                  {awaitingReview.slice(0, 2).map((item) => (
                    <li key={item.id}>
                      <Link to="/investigations" className="dash-list__row">
                        <span className="dash-list__main">
                          <strong>{item.title}</strong>
                          <small>Investigation awaiting review</small>
                        </span>
                        <Badge tone="info">Review</Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
                {overdueOrders.length ? (
                  <p className="workspace-muted">
                    {overdueOrders.length} work {overdueOrders.length === 1 ? "order is" : "orders are"} past the{" "}
                    {Math.floor(OVERDUE_DAYS)}-day response window.
                  </p>
                ) : null}
              </div>
            ) : (
              <EmptyState
                icon={<ShieldCheck size={32} aria-hidden="true" />}
                title="Nothing needs attention"
                description="Flagged assets, overdue work orders and investigations awaiting review appear here."
              />
            )}
          </Card>
        </div>

        <div className="grid grid--2">
          <Card
            title={`Maintenance activity · last 14 days`}
            headerAction={
              <Link className="workspace-text-link" to="/maintenance">
                History
              </Link>
            }
          >
            {timeline.length ? (
              <ol className="admin-timeline">
                {timeline.map((item) => (
                  <li key={item.id}>
                    <time dateTime={item.at}>{formatDateTime(item.at).replace(",", "")}</time>
                    <div>
                      <strong>{item.title}</strong>
                      <small>
                        {item.detail} · <span className="admin-tag">{item.kind}</span>
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState
                title="No activity recorded"
                description="Diagnostics, work orders, investigations and document uploads recorded in the last 14 days appear here."
              />
            )}
          </Card>

          <Card
            title="Downtime trend"
            headerAction={<Link className="workspace-text-link" to="/admin/performance">Performance</Link>}
          >
            {trend.some((bucket) => bucket.hours > 0) ? (
              <div className="stack">
                <div className="workspace-chart">
                  <ChartContainer width="100%" height="100%">
                    <BarChart data={trend} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
                      <CartesianGrid stroke="var(--color-border)" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                      <YAxis width={40} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                      <Tooltip
                        cursor={{ fill: "var(--color-bg)" }}
                        contentStyle={{
                          background: "var(--color-surface)",
                          border: "1px solid var(--color-border-strong)",
                          borderRadius: 8,
                        }}
                      />
                      <Bar dataKey="hours" name="Downtime hours" fill="var(--color-accent)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ChartContainer>
                </div>
                <p className="workspace-muted">
                  Weekly downtime booked from incident records, counted from incident start to recorded repair. Open incidents
                  count to now.
                </p>
              </div>
            ) : (
              <EmptyState
                title="No downtime booked"
                description="Work orders with an incident date and repair time build this trend."
              />
            )}
          </Card>
        </div>

        <Card
          title="Machine health by production line"
          headerAction={<Link className="workspace-text-link" to="/admin/assets">Asset register</Link>}
        >
          {areas.length ? (
            <div className="admin-meter">
              {areas.map((row) => (
                <div className="admin-meter__row" key={row.area}>
                  <span>{row.area}</span>
                  <span className="admin-meter__track">
                    <span
                      className="admin-meter__fill--ok admin-meter__fill"
                      style={{ width: `${row.total ? (row.healthy / row.total) * 100 : 0}%`, background: "var(--color-success)" }}
                    />
                  </span>
                  <span className="admin-meter__value">
                    {row.healthy}/{row.total} healthy
                    {row.attention ? ` · ${row.attention} flagged` : ""}
                  </span>
                </div>
              ))}
              <p className="workspace-muted">
                Lines and departments come from each asset&rsquo;s recorded metadata, falling back to its location. Unknown
                areas are grouped as Unassigned.
              </p>
            </div>
          ) : (
            <EmptyState title="No areas recorded" description="Assign a production line or department in the asset register." />
          )}
        </Card>

        <div className="grid grid--3">
          <Card title="Admin activity" headerAction={<Gauge size={18} aria-hidden="true" />}>
            {workspace.canViewAudit ? (
              logs.length ? (
                <ul className="workspace-record-list">
                  {logs.slice(0, 6).map((log) => (
                    <li key={log.id}>
                      <div>
                        <strong>{pretty(log.action)}</strong>
                        <small>
                          {memberById.get(log.userId ?? "")?.fullName ?? "System"} · {formatDateTime(log.createdAt)}
                        </small>
                      </div>
                      <Badge tone={log.outcome === "success" ? "success" : log.outcome === "denied" ? "warning" : "danger"}>
                        {log.outcome}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No audit events" description="Security and administration events appear here." />
              )
            ) : (
              <p className="workspace-muted">
                Administrator activity requires audit-log visibility, which is limited to the ADMIN role.
              </p>
            )}
          </Card>

          <Card title="Engineer workload" headerAction={<Wrench size={18} aria-hidden="true" />}>
            {team.some((row) => row.assets || row.openOrders) ? (
              <ul className="workspace-record-list">
                {team
                  .filter((row) => row.assets || row.openOrders)
                  .sort((a, b) => b.openOrders - a.openOrders || b.assets - a.assets)
                  .slice(0, 6)
                  .map((row) => (
                    <li key={row.membershipId}>
                      <div>
                        <strong>{row.fullName}</strong>
                        <small>{row.role}</small>
                      </div>
                      <span>{row.assets} assets · {row.openOrders} open</span>
                    </li>
                  ))}
              </ul>
            ) : (
              <EmptyState title="No assignments recorded" description="Assign a responsible engineer in the asset register." />
            )}
          </Card>

          <Card title="AI system status" headerAction={<Activity size={18} aria-hidden="true" />}>
            <ul className="workspace-record-list">
              <li>
                <div>
                  <strong>Fault model</strong>
                  <small>{models.versions[0]?.version ?? "No model version recorded"}</small>
                </div>
                <Badge tone={models.completed ? "success" : "neutral"}>{models.completed} runs</Badge>
              </li>
              <li>
                <div>
                  <strong>Latest scored fault</strong>
                  <small>{formatDateTime(models.latestRunAt)}</small>
                </div>
                <span>{models.latestFault ? pretty(models.latestFault) : "None"}</span>
              </li>
              <li>
                <div>
                  <strong>Knowledge documents</strong>
                  <small>Retrieval index</small>
                </div>
                <span>{documents.length} indexed</span>
              </li>
            </ul>
            <Link className="workspace-text-link" to="/admin/system">
              Open system health center
            </Link>
          </Card>
        </div>

        <p className="workspace-footnote">
          <AlertTriangle size={14} aria-hidden="true" />
          Figures come from live organization records. Condition counts use each asset&rsquo;s latest completed diagnostic;
          downtime and availability are derived from incident and repair timestamps. No sample statistics are shown.
        </p>
      </div>
    </ResponsiveContainer>
  );
}
