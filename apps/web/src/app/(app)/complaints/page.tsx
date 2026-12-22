"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { Button, Card, Input, Textarea, Modal, Badge, Field, PageHeader, EmptyState } from "@/components/ui";
import { PlusIcon, ComplaintIcon } from "@/components/icons";
import { toast } from "@/lib/toast";

type Complaint = {
  id: number; title: string; description: string;
  status: "open" | "in_review" | "resolved" | "closed";
  isAnonymous: boolean; createdAt: string;
  user: { id: number; name: string; departmentId: number | null };
};

const CAN_RESOLVE = ["super_admin", "director", "hr", "hod"];
const STATUS_TONE: Record<string, "neutral" | "warning" | "info" | "success" | "danger"> = {
  open: "warning", in_review: "info", resolved: "success", closed: "neutral",
};
const NEXT_STATUS: Record<string, Complaint["status"][]> = {
  open: ["in_review", "closed"], in_review: ["resolved", "closed"], resolved: ["closed"], closed: [],
};

export default function ComplaintsPage() {
  const [role, setRole] = useState<string | null>(null);
  const [list, setList] = useState<Complaint[]>([]);
  const [showNew, setShowNew] = useState(false);

  async function load() { setList(await apiJson<Complaint[]>("/complaints")); }
  useEffect(() => { setRole(localStorage.getItem("role")); load().catch((e) => toast.error(e.message)); }, []);

  async function setStatus(id: number, status: Complaint["status"]) {
    try { await apiJson(`/complaints/${id}/status`, { method: "POST", body: JSON.stringify({ status }) }); await load(); }
    catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Complaints"
        subtitle="Raise, track and resolve workplace concerns"
        action={<Button onClick={() => setShowNew(true)}><PlusIcon size={16} /> Raise complaint</Button>}
      />

      {list.length === 0 ? (
        <Card className="py-6"><EmptyState icon={<ComplaintIcon size={38} />} title="No complaints visible to you" /></Card>
      ) : (
        <div className="space-y-3">
          {list.map((c) => (
            <Card key={c.id} className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="font-display text-[16px] font-medium text-ink">{c.title}</h3>
                  <p className="mt-1 text-[12px] text-ink-muted">
                    By {c.isAnonymous ? "Anonymous" : c.user.name} · {new Date(c.createdAt).toLocaleString()}
                  </p>
                </div>
                <Badge tone={STATUS_TONE[c.status]}>{c.status}</Badge>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-[14px] text-ink">{c.description}</p>
              {role && CAN_RESOLVE.includes(role) && NEXT_STATUS[c.status].length > 0 && (
                <div className="mt-4 flex gap-2">
                  {NEXT_STATUS[c.status].map((s) => (
                    <Button key={s} variant="secondary" size="sm" onClick={() => setStatus(c.id, s)}>
                      Mark {s.replace("_", " ")}
                    </Button>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {showNew && <NewComplaintModal onClose={() => setShowNew(false)} onCreated={load} />}
    </div>
  );
}

function NewComplaintModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ title: "", description: "", isAnonymous: false });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (form.title.trim().length < 3 || form.description.trim().length < 10) return setErr("Title ≥ 3 chars, description ≥ 10 chars");
    setBusy(true);
    try { await apiJson("/complaints", { method: "POST", body: JSON.stringify(form) }); onClose(); onCreated(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Modal open={true} onClose={onClose} title="Raise a complaint" footer={
      <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} disabled={busy}>{busy ? "Submitting…" : "Submit"}</Button></>
    }>
      <div className="space-y-3">
        <Field label="Title"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Description"><Textarea rows={6} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
          <input type="checkbox" checked={form.isAnonymous} onChange={(e) => setForm({ ...form, isAnonymous: e.target.checked })} className="accent-brand" />
          Submit anonymously (your name is hidden from reviewers)
        </label>
        {err && <p className="text-[13px] text-danger">{err}</p>}
      </div>
    </Modal>
  );
}
