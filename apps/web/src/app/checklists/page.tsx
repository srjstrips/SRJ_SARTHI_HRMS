"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

type Item = { id: number; position: number; text: string };
type Template = {
  id: number;
  title: string;
  frequency: "daily" | "weekly" | "monthly";
  items: Item[];
};
type Run = {
  id: number;
  periodKey: string;
  completedCount: number;
  totalCount: number;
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
    if (list.length && !selected) {
      setSelected(list[0]);
    }
  }

  async function loadRun(t: Template) {
    const data = await apiJson<{ template: Template; run: Run }>(`/checklists/${t.id}/run`);
    setSelected(data.template);
    setRun(data.run);
  }

  useEffect(() => {
    setRole(localStorage.getItem("role"));
    load().catch((e) => alert(e.message));
  }, []);

  useEffect(() => {
    if (selected) loadRun(selected).catch(() => {});
  }, [selected?.id]);

  async function tick(itemId: number, checked: boolean) {
    if (!selected) return;
    try {
      const updated = await apiJson<Run>(`/checklists/${selected.id}/tick`, {
        method: "POST",
        body: JSON.stringify({ itemId, checked }),
      });
      setRun(updated);
    } catch (e) {
      alert((e as Error).message);
    }
  }

  function isChecked(itemId: number) {
    return run?.completions.some((c) => c.itemId === itemId && c.checked) ?? false;
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Checklists</h1>
        {role && CAN_MANAGE.includes(role) && (
          <button onClick={() => setShowNew(true)} className="rounded bg-slate-900 px-4 py-2 text-sm text-white">
            + New template
          </button>
        )}
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-[260px_1fr]">
        <aside className="space-y-2">
          {templates.length === 0 && (
            <p className="text-sm text-slate-500">No checklists assigned to you.</p>
          )}
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelected(t)}
              className={`w-full rounded border p-3 text-left ${selected?.id === t.id ? "border-slate-900 bg-slate-50" : "border-slate-200"}`}
            >
              <div className="text-sm font-medium">{t.title}</div>
              <div className="mt-0.5 text-xs text-slate-500">{t.frequency}</div>
            </button>
          ))}
        </aside>

        <section>
          {selected && run ? (
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">{selected.title}</h2>
                <span className="text-sm text-slate-500">
                  {run.completedCount}/{run.totalCount} · {run.periodKey}
                </span>
              </div>
              <ul className="mt-4 space-y-2">
                {selected.items.map((item) => (
                  <li key={item.id} className="flex items-start gap-3 rounded border border-slate-200 p-3">
                    <input
                      type="checkbox"
                      checked={isChecked(item.id)}
                      onChange={(e) => tick(item.id, e.target.checked)}
                      className="mt-1 h-4 w-4"
                    />
                    <span className={isChecked(item.id) ? "text-slate-500 line-through" : ""}>
                      {item.text}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-slate-500">Select a checklist.</p>
          )}
        </section>
      </div>

      {showNew && <NewTemplateModal onClose={() => setShowNew(false)} onCreated={load} />}
    </main>
  );
}

function NewTemplateModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    title: "",
    frequency: "daily" as "daily" | "weekly" | "monthly",
    targetRole: "",
    targetDeptId: "",
    itemsText: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    const items = form.itemsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (form.title.length < 2 || items.length === 0) {
      setErr("Title and at least one item required");
      return;
    }
    setBusy(true);
    try {
      await apiJson("/checklists", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          frequency: form.frequency,
          targetRole: form.targetRole || undefined,
          targetDeptId: form.targetDeptId ? Number(form.targetDeptId) : undefined,
          items,
        }),
      });
      onClose();
      onCreated();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded bg-white p-6">
        <h2 className="text-lg font-semibold">New checklist template</h2>
        <div className="mt-4 space-y-3">
          <input className="w-full rounded border px-3 py-2" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div className="grid grid-cols-3 gap-3">
            <select className="rounded border px-3 py-2" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value as typeof form.frequency })}>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
            <input className="rounded border px-3 py-2" placeholder="Target role (optional)" value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })} />
            <input type="number" className="rounded border px-3 py-2" placeholder="Dept ID (optional)" value={form.targetDeptId} onChange={(e) => setForm({ ...form, targetDeptId: e.target.value })} />
          </div>
          <textarea className="w-full rounded border px-3 py-2 font-mono text-sm" rows={6} placeholder="One item per line" value={form.itemsText} onChange={(e) => setForm({ ...form, itemsText: e.target.value })} />
        </div>
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded border px-4 py-2 text-sm">Cancel</button>
          <button onClick={submit} disabled={busy} className="rounded bg-slate-900 px-4 py-2 text-sm text-white">
            {busy ? "Creating…" : "Create"}
          </button>
        </div>
      </div>
    </div>
  );
}
