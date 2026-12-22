"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { Button, Card, Input, Select, Textarea, Modal, Badge, Field, PageHeader, EmptyState } from "@/components/ui";
import { PlusIcon, NoticeIcon } from "@/components/icons";
import { toast } from "@/lib/toast";

type Notice = {
  id: number; title: string; content: string;
  targetRole: string | null; targetDeptId: number | null;
  expiresAt: string | null; createdAt: string;
  user: { id: number; name: string; role: string };
};

const CAN_POST = ["super_admin", "director", "hr", "hod"];
const CAN_EDIT_ANY = ["super_admin", "director", "hr"];
const ROLE_OPTIONS = ["employee", "hod", "hr", "director", "super_admin"];

export default function NoticesPage() {
  const [role, setRole] = useState<string | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [userId, setUserId] = useState<number | null>(null);

  async function load() { setNotices(await apiJson<Notice[]>("/notices")); }
  useEffect(() => {
    setRole(localStorage.getItem("role"));
    apiJson<{ id: number }>("/users/me").then((u) => setUserId(u.id)).catch(() => {});
    load().catch((e) => toast.error(e.message));
  }, []);

  async function remove(id: number) {
    if (!confirm("Delete this notice?")) return;
    try { await apiJson(`/notices/${id}`, { method: "DELETE" }); await load(); } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements"
        subtitle="Company and department-wide notices"
        action={role && CAN_POST.includes(role) && (
          <Button onClick={() => setShowNew(true)}><PlusIcon size={16} /> Post notice</Button>
        )}
      />

      {notices.length === 0 ? (
        <Card className="py-6"><EmptyState icon={<NoticeIcon size={38} />} title="No notices yet" /></Card>
      ) : (
        <div className="space-y-3">
          {notices.map((n) => {
            const canEdit = userId === n.user.id || (role && CAN_EDIT_ANY.includes(role));
            return (
              <Card key={n.id} className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="font-display text-[16px] font-medium text-ink">{n.title}</h3>
                    <p className="mt-1 text-[12px] text-ink-muted">
                      By {n.user.name} ({n.user.role}) · {new Date(n.createdAt).toLocaleString()}
                      {n.expiresAt && <> · expires {new Date(n.expiresAt).toLocaleDateString()}</>}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {n.targetRole && <Badge tone="brand">→ {n.targetRole}</Badge>}
                    {n.targetDeptId && <Badge tone="warning">dept #{n.targetDeptId}</Badge>}
                    {canEdit && (
                      <button onClick={() => remove(n.id)} className="text-[13px] text-danger">Delete</button>
                    )}
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-[14px] text-ink">{n.content}</p>
              </Card>
            );
          })}
        </div>
      )}

      {showNew && <NewNoticeModal onClose={() => setShowNew(false)} onCreated={load} />}
    </div>
  );
}

function NewNoticeModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ title: "", content: "", targetRole: "", targetDeptId: "", expiresAt: "" });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!form.title.trim() || !form.content.trim()) return setErr("Title and content required");
    setBusy(true);
    try {
      await apiJson("/notices", { method: "POST", body: JSON.stringify({
        title: form.title, content: form.content,
        targetRole: form.targetRole || undefined,
        targetDeptId: form.targetDeptId ? Number(form.targetDeptId) : undefined,
        expiresAt: form.expiresAt || undefined,
      }) });
      onClose(); onCreated();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Modal open={true} onClose={onClose} title="New notice" footer={
      <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} disabled={busy}>{busy ? "Posting…" : "Post"}</Button></>
    }>
      <div className="space-y-3">
        <Field label="Title"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Content"><Textarea rows={6} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Target role">
            <Select value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })}>
              <option value="">All roles</option>
              {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label="Target dept ID"><Input type="number" value={form.targetDeptId} onChange={(e) => setForm({ ...form, targetDeptId: e.target.value })} /></Field>
        </div>
        <Field label="Expires"><Input type="date" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} /></Field>
        {err && <p className="text-[13px] text-danger">{err}</p>}
      </div>
    </Modal>
  );
}
