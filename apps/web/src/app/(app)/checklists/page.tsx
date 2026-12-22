"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { Button, Card, Input, Select, Textarea, Modal, Badge, Field, PageHeader, EmptyState } from "@/components/ui";
import { PlusIcon, ChecklistIcon } from "@/components/icons";
import { toast } from "@/lib/toast";

type Item = { id: number; position: number; text: string };
type Template = { id: number; title: string; frequency: "daily" | "weekly" | "monthly"; items: Item[] };
type Run = {
  id: number; periodKey: string; completedCount: number; totalCount: number;
  completions: { itemId: number; checked: boolean; note: string | null }[];
};

const CAN_MANAGE = ["super_admin", "director", "hr", "hod"];

export default function ChecklistsPage() {
  const [role, setRole] = useState<string | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selected, setSelected] = useState<Template | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [showNew, setShowNew] = useState(false);

  async function load() {
    const list = await apiJson<Template[]>("/checklists");
    setTemplates(list);
    if (list.length && !selected) setSelected(list[0]);
  }
  async function loadRun(t: Template) {
    const data = await apiJson<{ template: Template; run: Run }>(`/checklists/${t.id}/run`);
    setSelected(data.template); setRun(data.run);
  }

  useEffect(() => { setRole(localStorage.getItem("role")); load().catch((e) => toast.error(e.message)); }, []);
  useEffect(() => { if (selected) loadRun(selected).catch((e) => toast.error(e.message)); }, [selected?.id]);

  async function tick(itemId: number, checked: boolean) {
    if (!selected) return;
    try { setRun(await apiJson<Run>(`/checklists/${selected.id}/tick`, { method: "POST", body: JSON.stringify({ itemId, checked }) })); }
    catch (e) { toast.error((e as Error).message); }
  }
  const isChecked = (itemId: number) => run?.completions.some((c) => c.itemId === itemId && c.checked) ?? false;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Checklists"
        subtitle="Daily, weekly and monthly routines"
        action={role && CAN_MANAGE.includes(role) && (
          <Button onClick={() => setShowNew(true)}><PlusIcon size={16} /> New template</Button>
        )}
      />

      <div className="grid gap-6 md:grid-cols-[260px_1fr]">
        <aside className="space-y-2">
          {templates.length === 0 && (
            <Card className="py-5"><EmptyState icon={<ChecklistIcon size={38} />} title="No checklists assigned" /></Card>
          )}
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelected(t)}
              className={`block w-full rounded-card border p-3 text-left transition-colors ${selected?.id === t.id ? "border-brand bg-brand-light" : "border-line bg-card hover:bg-kpi"}`}
            >
              <div className="text-[14px] font-medium text-ink">{t.title}</div>
              <div className="mt-0.5 text-[12px] text-ink-muted capitalize">{t.frequency}</div>
            </button>
          ))}
        </aside>

        <Card className="p-5">
          {selected && run ? (
            <>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[18px] font-medium">{selected.title}</h2>
                <Badge tone="brand">{run.completedCount}/{run.totalCount} · {run.periodKey}</Badge>
              </div>
              <ul className="mt-4 space-y-2">
                {selected.items.map((item) => (
                  <li key={item.id} className="flex items-start gap-3 rounded-lg border border-divider bg-white px-3 py-2.5">
                    <input type="checkbox" checked={isChecked(item.id)} onChange={(e) => tick(item.id, e.target.checked)} className="mt-1 h-4 w-4 accent-brand" />
                    <span className={`text-[14px] ${isChecked(item.id) ? "text-ink-muted line-through" : "text-ink"}`}>{item.text}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState title="Select a checklist" />
          )}
        </Card>
      </div>

      {showNew && <NewTemplateModal onClose={() => setShowNew(false)} onCreated={load} />}
    </div>
  );
}

function NewTemplateModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ title: "", frequency: "daily" as "daily" | "weekly" | "monthly", targetRole: "", targetDeptId: "", itemsText: "" });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    const items = form.itemsText.split("\n").map((s) => s.trim()).filter(Boolean);
    if (form.title.length < 2 || items.length === 0) return setErr("Title and at least one item required");
    setBusy(true);
    try {
      await apiJson("/checklists", { method: "POST", body: JSON.stringify({
        title: form.title, frequency: form.frequency,
        targetRole: form.targetRole || undefined,
        targetDeptId: form.targetDeptId ? Number(form.targetDeptId) : undefined,
        items,
      })});
      onClose(); onCreated();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Modal open={true} onClose={onClose} title="New checklist template" footer={
      <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} disabled={busy}>{busy ? "Creating…" : "Create"}</Button></>
    }>
      <div className="space-y-3">
        <Field label="Title"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Frequency">
            <Select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value as typeof form.frequency })}>
              <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
            </Select>
          </Field>
          <Field label="Target role"><Input value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })} /></Field>
          <Field label="Dept ID"><Input type="number" value={form.targetDeptId} onChange={(e) => setForm({ ...form, targetDeptId: e.target.value })} /></Field>
        </div>
        <Field label="Items (one per line)">
          <Textarea rows={6} value={form.itemsText} onChange={(e) => setForm({ ...form, itemsText: e.target.value })} />
        </Field>
        {err && <p className="text-[13px] text-danger">{err}</p>}
      </div>
    </Modal>
  );
}
