"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { Button, Kpi, Card, Input, Select, Textarea, Modal, Badge, Field, Table, Thead, Tr, Th, Td, PageHeader, EmptyState } from "@/components/ui";
import { PlusIcon, LeaveIcon } from "@/components/icons";

type Balance = { casual: string; sick: string; earned: string; year: number };
type LeaveApp = {
  id: number; type: "casual" | "sick" | "earned" | "unpaid";
  startDate: string; endDate: string; days: string; reason: string;
  status: "pending" | "hod_approved" | "approved" | "rejected" | "cancelled";
  hodRemark?: string | null; hrRemark?: string | null;
  user?: { id: number; name: string };
};
const TONE: Record<string, "neutral" | "warning" | "info" | "success" | "danger"> = {
  pending: "warning", hod_approved: "info", approved: "success",
  rejected: "danger", cancelled: "neutral",
};

export default function LeavePage() {
  const [role, setRole] = useState<string | null>(null);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [mine, setMine] = useState<LeaveApp[]>([]);
  const [hodQueue, setHodQueue] = useState<LeaveApp[]>([]);
  const [hrQueue, setHrQueue] = useState<LeaveApp[]>([]);
  const [showApply, setShowApply] = useState(false);

  async function load() {
    const [b, m] = await Promise.all([ apiJson<Balance>("/leave/balance"), apiJson<LeaveApp[]>("/leave/me") ]);
    setBalance(b); setMine(m);
    const r = localStorage.getItem("role");
    if (r === "hod" || r === "super_admin") apiJson<LeaveApp[]>("/leave/pending/hod").then(setHodQueue).catch(() => {});
    if (r === "hr" || r === "super_admin")  apiJson<LeaveApp[]>("/leave/pending/hr").then(setHrQueue).catch(() => {});
  }
  useEffect(() => { setRole(localStorage.getItem("role")); load().catch((e) => alert(e.message)); }, []);

  async function decide(id: number, who: "hod" | "hr", decision: "approve" | "reject") {
    const remark = decision === "reject" ? prompt("Reason?") ?? "" : undefined;
    try { await apiJson(`/leave/${id}/${who}-decide`, { method: "POST", body: JSON.stringify({ decision, remark }) }); await load(); }
    catch (e) { alert((e as Error).message); }
  }
  async function cancel(id: number) {
    if (!confirm("Cancel this request?")) return;
    try { await apiJson(`/leave/${id}/cancel`, { method: "POST" }); await load(); } catch (e) { alert((e as Error).message); }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leave"
        subtitle="Apply and track your leave requests"
        action={<Button onClick={() => setShowApply(true)}><PlusIcon size={16} /> Apply</Button>}
      />

      {balance && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi label="Casual" value={Number(balance.casual)} icon={<LeaveIcon size={20} />} />
          <Kpi label="Sick" value={Number(balance.sick)} icon={<LeaveIcon size={20} />} />
          <Kpi label="Earned" value={Number(balance.earned)} icon={<LeaveIcon size={20} />} />
        </div>
      )}

      <section>
        <h2 className="mb-3 font-display text-[18px] font-medium">My applications</h2>
        <List items={mine} onCancel={cancel} />
      </section>

      {(role === "hod" || role === "super_admin") && (
        <section>
          <h2 className="mb-3 font-display text-[18px] font-medium">Pending — HOD review</h2>
          <List items={hodQueue} showUser action={(id) => (
            <div className="flex justify-end gap-2">
              <Button size="sm" onClick={() => decide(id, "hod", "approve")}>Approve</Button>
              <Button size="sm" variant="danger" onClick={() => decide(id, "hod", "reject")}>Reject</Button>
            </div>
          )} />
        </section>
      )}

      {(role === "hr" || role === "super_admin") && (
        <section>
          <h2 className="mb-3 font-display text-[18px] font-medium">Pending — HR final</h2>
          <List items={hrQueue} showUser action={(id) => (
            <div className="flex justify-end gap-2">
              <Button size="sm" onClick={() => decide(id, "hr", "approve")}>Approve</Button>
              <Button size="sm" variant="danger" onClick={() => decide(id, "hr", "reject")}>Reject</Button>
            </div>
          )} />
        </section>
      )}

      {showApply && <ApplyModal onClose={() => setShowApply(false)} onDone={load} />}
    </div>
  );
}

function List({ items, action, onCancel, showUser }: { items: LeaveApp[]; action?: (id: number) => React.ReactNode; onCancel?: (id: number) => void; showUser?: boolean; }) {
  if (items.length === 0) return <Card className="py-6"><EmptyState title="Nothing here" /></Card>;
  return (
    <Table>
      <Thead>
        <tr>
          {showUser && <Th>User</Th>}
          <Th>Type</Th><Th>From</Th><Th>To</Th><Th align="right">Days</Th><Th>Reason</Th><Th>Status</Th><Th align="right">Actions</Th>
        </tr>
      </Thead>
      <tbody>
        {items.map((a) => (
          <Tr key={a.id}>
            {showUser && <Td>{a.user?.name ?? "—"}</Td>}
            <Td className="capitalize">{a.type}</Td>
            <Td>{new Date(a.startDate).toLocaleDateString()}</Td>
            <Td>{new Date(a.endDate).toLocaleDateString()}</Td>
            <Td align="right">{Number(a.days)}</Td>
            <Td>{a.reason}</Td>
            <Td><Badge tone={TONE[a.status]}>{a.status}</Badge></Td>
            <Td align="right">
              {action?.(a.id)}
              {onCancel && ["pending", "hod_approved"].includes(a.status) && (
                <button onClick={() => onCancel(a.id)} className="text-[13px] text-ink-muted hover:text-ink">Cancel</button>
              )}
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

function ApplyModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ type: "casual" as "casual" | "sick" | "earned" | "unpaid", startDate: "", endDate: "", reason: "" });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!form.startDate || !form.endDate || form.reason.trim().length < 3) return setErr("Dates and reason required");
    setBusy(true);
    try { await apiJson("/leave/apply", { method: "POST", body: JSON.stringify(form) }); onClose(); onDone(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Modal open={true} onClose={onClose} title="Apply for leave" footer={
      <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} disabled={busy}>{busy ? "Submitting…" : "Submit"}</Button></>
    }>
      <div className="space-y-3">
        <Field label="Type">
          <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as typeof form.type })}>
            <option value="casual">Casual</option><option value="sick">Sick</option><option value="earned">Earned</option><option value="unpaid">Unpaid</option>
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From"><Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></Field>
          <Field label="To"><Input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
        </div>
        <Field label="Reason"><Textarea rows={4} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
        {err && <p className="text-[13px] text-danger">{err}</p>}
      </div>
    </Modal>
  );
}
