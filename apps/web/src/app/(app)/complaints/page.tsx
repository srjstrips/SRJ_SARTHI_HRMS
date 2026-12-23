"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { Button, Input, Textarea, Modal, Field } from "@/components/ui";
import { CARD, BTN_PRIMARY, Chip, PageTitle, Empty, type Tone } from "@/components/kit";
import { toast } from "@/lib/toast";

type Complaint = {
  id: number; title: string; description: string;
  status: "open" | "in_review" | "resolved" | "closed";
  isAnonymous: boolean; createdAt: string;
  user: { id: number; name: string; departmentId: number | null };
};

const CAN_RESOLVE = ["super_admin", "director", "hr", "hod"];
const STATUS_TONE: Record<string, Tone> = {
  open: "warning", in_review: "info", resolved: "success", closed: "neutral",
};
const STATUS_LABEL: Record<string, string> = { open: "Received", in_review: "Being checked", resolved: "Solved", closed: "Closed" };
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
      <PageTitle title="Complaints" subtitle="Tell us about a problem at work. We will look into it.">
        <button onClick={() => setShowNew(true)} className={BTN_PRIMARY}>+ Raise a complaint</button>
      </PageTitle>
      {/* TODO: reply time "[X] days" to be confirmed by HR before showing it here. */}

      {list.length === 0 ? (
        <div className={`${CARD} p-6`}><Empty title="No complaints to show" hint="Press “Raise a complaint” if something is wrong." /></div>
      ) : (
        <div className="space-y-3">
          {list.map((c) => (
            <div key={c.id} className={`${CARD} p-5`}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-[1.125rem] font-bold">{c.title}</h3>
                  <p className="mt-1 text-[1.125rem] text-ink-muted">
                    By {c.isAnonymous ? "Anonymous" : c.user.name} · {new Date(c.createdAt).toLocaleString()}
                  </p>
                </div>
                <Chip tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Chip>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-[1.125rem]">{c.description}</p>
              {role && CAN_RESOLVE.includes(role) && NEXT_STATUS[c.status].length > 0 && (
                <div className="mt-4 flex flex-wrap gap-3">
                  {NEXT_STATUS[c.status].map((s) => (
                    <Button key={s} variant="secondary" size="lg" onClick={() => setStatus(c.id, s)}>
                      Mark as {STATUS_LABEL[s].toLowerCase()}
                    </Button>
                  ))}
                </div>
              )}
            </div>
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
        <label className="flex items-center gap-2 text-[1.125rem]">
          <input type="checkbox" checked={form.isAnonymous} onChange={(e) => setForm({ ...form, isAnonymous: e.target.checked })} className="h-6 w-6 accent-brand" />
          Submit anonymously (your name is hidden from reviewers)
        </label>
        {err && <p className="text-[1.125rem] font-bold text-danger">{err}</p>}
      </div>
    </Modal>
  );
}
