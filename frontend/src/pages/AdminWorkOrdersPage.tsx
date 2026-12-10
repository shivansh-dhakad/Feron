import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardList, Plus, Search } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, Input, LoadingIndicator, PageHeader, ResponsiveContainer, Select } from "../components/ui";
import { ApiClientError, apiMutate } from "../lib/api";
import {
  OVERDUE_DAYS,
  formatDate,
  pretty,
  teamRows,
  useAdminWorkspace,
  workOrderRows,
  type WorkOrderRow,
} from "../lib/admin";

const ResponseSchema = z.object({ success: z.literal(true), data: z.unknown() }).passthrough();

type Filter = "all" | "open" | "overdue" | "completed";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "open", label: "Open" },
  { key: "overdue", label: "Overdue" },
  { key: "completed", label: "Completed" },
];

const STATUS_TONE: Record<string, "warning" | "success" | "neutral"> = {
  OPEN: "warning",
  RESOLVED: "success",
  CLOSED: "neutral",
};

export function AdminWorkOrdersPage() {
  const { hasPermission } = useAuth();
  const workspace = useAdminWorkspace();
  const queryClient = useQueryClient();
  const canWrite = hasPermission("machines:write");

  const machines = workspace.machines.data?.items ?? [];
  const cases = workspace.cases.data ?? [];
  const diagnostics = workspace.diagnostics.data ?? [];
  const members = workspace.members.data ?? [];
  const logs = workspace.audit.data ?? [];

  const [filter, setFilter] = useState<Filter>("open");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [machineId, setMachineId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const memberName = (userId: string) => members.find((member) => member.userId === userId)?.fullName ?? "Engineer";
  const orders = useMemo(
    () => workOrderRows(machines, cases, diagnostics, memberName),
    [machines, cases, diagnostics, members],
  );
  const team = useMemo(() => teamRows(members, machines, cases, logs), [members, machines, cases, logs]);

  const counts = useMemo(
    () => ({
      all: orders.length,
      open: orders.filter((order) => order.status === "OPEN").length,
      overdue: orders.filter((order) => order.overdue).length,
      completed: orders.filter((order) => order.status !== "OPEN").length,
    }),
    [orders],
  );

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return orders
      .filter((order) => {
        if (filter === "open") return order.status === "OPEN";
        if (filter === "overdue") return order.overdue;
        if (filter === "completed") return order.status !== "OPEN";
        return true;
      })
      .filter((order) => !needle || `${order.title} ${order.machineName} ${order.ownerName}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
        if (a.status !== b.status) return a.status === "OPEN" ? -1 : 1;
        return b.ageDays - a.ageDays;
      });
  }, [orders, filter, search]);

  const workload = useMemo(
    () =>
      [...team]
        .sort((a, b) => b.openOrders - a.openOrders || b.assets - a.assets)
        .filter((row) => row.openOrders || row.assets)
        .slice(0, 8),
    [team],
  );

  async function createOrder(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    if (!machineId) {
      setError("Select the asset this work order belongs to.");
      return;
    }
    setSaving(true);
    try {
      await apiMutate("POST", "/maintenance-cases", {
        schema: ResponseSchema,
        body: {
          machineId,
          title: title.trim(),
          description: description.trim() || null,
          status: "OPEN",
          occurredAt: new Date().toISOString(),
        },
      });
      setTitle("");
      setDescription("");
      setMachineId("");
      setShowForm(false);
      setFeedback("Work order created.");
      await queryClient.invalidateQueries({ queryKey: ["workspace", "cases"] });
      await queryClient.invalidateQueries({ queryKey: ["org", "audit-logs"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "The work order could not be created.");
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(order: WorkOrderRow, status: "OPEN" | "RESOLVED" | "CLOSED") {
    setBusyId(order.id);
    setError(null);
    setFeedback(null);
    try {
      await apiMutate("PATCH", `/maintenance-cases/${order.id}`, { schema: ResponseSchema, body: { status } });
      setFeedback(
        status === "OPEN" ? `Work order reopened: ${order.title}` : status === "RESOLVED" ? `Repair recorded: ${order.title}` : `Work order closed: ${order.title}`,
      );
      await queryClient.invalidateQueries({ queryKey: ["workspace", "cases"] });
      await queryClient.invalidateQueries({ queryKey: ["org", "audit-logs"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "The work order status could not be updated.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <ResponsiveContainer size="wide" className="admin-board">
      <PageHeader
        eyebrow="Maintenance management"
        title="Work orders"
        description="Open, in-progress and completed maintenance work across the plant, with the asset owner accountable for each job."
        actions={
          canWrite ? (
            <Button leadingIcon={<Plus size={16} aria-hidden="true" />} onClick={() => { setShowForm((open) => !open); setError(null); }}>
              New work order
            </Button>
          ) : undefined
        }
      />

      <div className="stack">
        {feedback ? <p className="workspace-success" role="status">{feedback}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}

        <section aria-label="Work order metrics" className="admin-kpis">
          <article className="admin-kpi">
            <p className="admin-kpi__label">Open</p>
            <p className="admin-kpi__value">{counts.open}</p>
          </article>
          <article className={`admin-kpi${counts.overdue ? " is-danger" : ""}`}>
            <p className="admin-kpi__label">Overdue (&gt; {OVERDUE_DAYS} days)</p>
            <p className="admin-kpi__value">{counts.overdue}</p>
          </article>
          <article className="admin-kpi">
            <p className="admin-kpi__label">Resolved or closed</p>
            <p className="admin-kpi__value">{counts.completed}</p>
          </article>
          <article className="admin-kpi">
            <p className="admin-kpi__label">Total recorded</p>
            <p className="admin-kpi__value">{counts.all}</p>
          </article>
        </section>

        {showForm && canWrite ? (
          <Card title="Create a work order">
            <form className="stack" onSubmit={(event) => void createOrder(event)}>
              <div className="workspace-form-grid">
                <Select
                  label="Asset"
                  placeholder="Select an asset"
                  value={machineId}
                  options={machines.filter((machine) => !machine.archivedAt).map((machine) => ({ value: machine.id, label: machine.name }))}
                  onChange={(event) => setMachineId(event.target.value)}
                />
                <Input label="Work order title" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={240} />
              </div>
              <label className="field">
                <span className="field__label">What was observed</span>
                <textarea className="control workspace-textarea" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={20_000} />
              </label>
              <div className="row">
                <Button type="submit" loading={saving}>Create work order</Button>
                <Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
              </div>
            </form>
          </Card>
        ) : null}

        <div className="admin-toolbar">
          <div className="admin-toggle-row" role="group" aria-label="Filter work orders">
            {FILTERS.map((item) => (
              <Button
                key={item.key}
                size="sm"
                variant={filter === item.key ? "primary" : "secondary"}
                onClick={() => setFilter(item.key)}
              >
                {item.label} ({counts[item.key]})
              </Button>
            ))}
          </div>
          <label className="workspace-search" style={{ flex: "1 1 16rem" }}>
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Search work orders</span>
            <input className="control" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search work order, asset or engineer" />
          </label>
        </div>

        <Card title={`Work orders · ${visible.length}`} headerAction={<ClipboardList size={18} aria-hidden="true" />}>
          {workspace.cases.isPending ? (
            <LoadingIndicator label="Loading work orders" />
          ) : visible.length ? (
            <>
              <div className="workspace-table-desktop">
                <table className="schema-table">
                  <thead>
                    <tr>
                      <th scope="col">Work order</th>
                      <th scope="col">Asset</th>
                      <th scope="col">Status</th>
                      <th scope="col">Accountable engineer</th>
                      <th scope="col">Opened</th>
                      <th scope="col">Age</th>
                      <th scope="col">Priority</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((order) => (
                      <tr key={order.id}>
                        <td>
                          <strong>{order.title}</strong>
                          <br />
                          <small className="workspace-muted">{order.corrective ? "Corrective · linked diagnostic" : "Corrective · no linked diagnostic"}</small>
                        </td>
                        <td>{order.machineName}</td>
                        <td>
                          <Badge tone={STATUS_TONE[order.status] ?? "neutral"}>{pretty(order.status)}</Badge>
                          {order.overdue ? <> <Badge tone="danger">Overdue</Badge></> : null}
                        </td>
                        <td>{order.ownerName}</td>
                        <td>{formatDate(order.openedAt)}</td>
                        <td>{Math.floor(order.ageDays)} d</td>
                        <td><Badge tone={order.priority === "High" ? "danger" : "neutral"}>{order.priority}</Badge></td>
                        <td>
                          {canWrite ? (
                            <div className="row">
                              {order.status === "OPEN" ? (
                                <>
                                  <Button size="sm" variant="secondary" loading={busyId === order.id} onClick={() => void setStatus(order, "RESOLVED")}>Mark resolved</Button>
                                  <Button size="sm" variant="ghost" onClick={() => void setStatus(order, "CLOSED")}>Close</Button>
                                </>
                              ) : null}
                              {order.status === "RESOLVED" ? (
                                <>
                                  <Button size="sm" variant="secondary" loading={busyId === order.id} onClick={() => void setStatus(order, "CLOSED")}>Approve closure</Button>
                                  <Button size="sm" variant="ghost" onClick={() => void setStatus(order, "OPEN")}>Reopen</Button>
                                </>
                              ) : null}
                              {order.status === "CLOSED" ? (
                                <Button size="sm" variant="ghost" onClick={() => void setStatus(order, "OPEN")}>Reopen</Button>
                              ) : null}
                            </div>
                          ) : (
                            <span className="workspace-muted">Read only</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="workspace-mobile-list">
                {visible.map((order) => (
                  <article className="workspace-mobile-card" key={order.id}>
                    <div className="workspace-card-heading">
                      <strong>{order.title}</strong>
                      <Badge tone={STATUS_TONE[order.status] ?? "neutral"}>{pretty(order.status)}</Badge>
                    </div>
                    <dl className="workspace-details workspace-details--compact">
                      <div><dt>Asset</dt><dd>{order.machineName}</dd></div>
                      <div><dt>Engineer</dt><dd>{order.ownerName}</dd></div>
                      <div><dt>Opened</dt><dd>{formatDate(order.openedAt)}</dd></div>
                      <div><dt>Age</dt><dd>{Math.floor(order.ageDays)} days</dd></div>
                      <div><dt>Priority</dt><dd>{order.priority}</dd></div>
                      <div><dt>Overdue</dt><dd>{order.overdue ? `Yes (> ${OVERDUE_DAYS} days)` : "No"}</dd></div>
                    </dl>
                    {canWrite ? (
                      <div className="row">
                        {order.status === "OPEN" ? <Button size="sm" variant="secondary" onClick={() => void setStatus(order, "RESOLVED")}>Mark resolved</Button> : null}
                        {order.status === "RESOLVED" ? <Button size="sm" variant="secondary" onClick={() => void setStatus(order, "CLOSED")}>Approve closure</Button> : null}
                        {order.status !== "OPEN" ? <Button size="sm" variant="ghost" onClick={() => void setStatus(order, "OPEN")}>Reopen</Button> : null}
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              icon={<CheckCircle2 size={32} aria-hidden="true" />}
              title={filter === "open" && !search ? "No open work orders" : "No matching work orders"}
              description={
                filter === "open" && !search
                  ? "New breakdowns and planned jobs appear here as soon as they are recorded."
                  : "Adjust the filter or search term."
              }
            />
          )}
        </Card>

        <Card title="Engineer workload">
          {workload.length ? (
            <div className="admin-meter">
              {workload.map((row) => {
                const max = Math.max(...workload.map((item) => item.openOrders), 1);
                return (
                  <div className="admin-meter__row" key={row.membershipId}>
                    <span>{row.fullName}<br /><small className="workspace-muted">{row.role}</small></span>
                    <span className="admin-meter__track">
                      <span className="admin-meter__fill" style={{ width: `${(row.openOrders / max) * 100}%` }} />
                    </span>
                    <span className="admin-meter__value">{row.openOrders} open · {row.assets} assets</span>
                  </div>
                );
              })}
              <p className="workspace-muted">
                Workload counts open work orders for assets where this engineer is the responsible owner. Assignment is managed
                on the asset record, so reassigning the owner moves future work with it.
              </p>
            </div>
          ) : (
            <EmptyState title="No workload recorded" description="Assign responsible engineers in the asset register to build workload." />
          )}
        </Card>

        <div className="workspace-callout">
          <strong>Work-order lifecycle</strong>
          <p>
            OPEN → RESOLVED records the repair completion time. RESOLVED → CLOSED is the administrator&rsquo;s closure
            approval. Reopening restores the job to the open queue. Every transition is written to the organization audit log.
          </p>
        </div>
      </div>
    </ResponsiveContainer>
  );
}
