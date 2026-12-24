"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { Button, Input, Select, Textarea, Modal, Field } from "@/components/ui";
import { CARD, BTN_PRIMARY, BTN_OUTLINE, Chip, PageTitle, Empty, INPUT } from "@/components/kit";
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
  async function archive() {
    if (!selected || !confirm(`Archive "${selected.title}"? It will be hidden from everyone.`)) return;
    try {
      await apiJson(`/checklists/${selected.id}/archive`, { method: "PATCH" });
      toast.success("Checklist archived");
      const list = await apiJson<Template[]>("/checklists");
      setTemplates(list);
      setRun(null);
      setSelected(list[0] ?? null);
    } catch (e) { toast.error((e as Error).message); }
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

  // TODO(backend): API has no "problem" state or photo. "Problem" is kept on screen only; OK is saved with the same tick call as before.
  const [problems, setProblems] = useState<Record<number, string>>({});
  const [idx, setIdx] = useState(0);
  useEffect(() => { setIdx(0); setProblems({}); }, [selected?.id]);

  function pickOk(itemId: number) {
    setProblems((p) => { const n = { ...p }; delete n[itemId]; return n; });
    if (!isChecked(itemId)) tick(itemId, true);
  }
  function pickProblem(itemId: number) {
    if (isChecked(itemId)) tick(itemId, false);
    setProblems((p) => (itemId in p ? p : { ...p, [itemId]: "" }));
  }

  const items = selected?.items ?? [];
  const done = run?.completedCount ?? 0;
  const total = run?.totalCount ?? items.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const cur = items[Math.min(idx, Math.max(items.length - 1, 0))];

  const okBtn = (on: boolean) => `min-h-[44px] rounded-[12px] border-2 px-6 text-base font-bold ${on ? "border-success bg-success text-white" : "border-line bg-white text-ink hover:bg-[#F5F5F4]"}`;
  const badBtn = (on: boolean) => `min-h-[44px] rounded-[12px] border-2 px-6 text-base font-bold ${on ? "border-danger bg-danger text-white" : "border-line bg-white text-ink hover:bg-[#F5F5F4]"}`;

  return (
    <div className="space-y-6">
      <PageTitle title="Checklists" subtitle="Tick each point: OK, or Problem if something is wrong.">
        {role && CAN_MANAGE.includes(role) && (
          <button onClick={() => setShowNew(true)} className={BTN_PRIMARY}>+ New checklist</button>
        )}
      </PageTitle>

      {templates.length === 0 ? (
        <div className={`${CARD} p-6`}><Empty title="No checklists assigned" hint="Your HOD will assign checklists to you." /></div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          <aside className="space-y-3">
            {templates.map((t) => {
              const on = selected?.id === t.id;
              return (
                <button key={t.id} onClick={() => setSelected(t)} aria-pressed={on}
                  className={`block w-full rounded-[16px] border-2 p-4 text-left ${on ? "border-brand bg-brand-light" : "border-line bg-white hover:bg-[#F5F5F4]"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <b className="text-base">{t.title}</b>
                    <Chip tone={on && done >= total && total > 0 ? "success" : "neutral"}>{t.frequency === "daily" ? "Today" : t.frequency === "weekly" ? "Weekly" : "Monthly"}</Chip>
                  </div>
                  {on && run && (
                    <>
                      <div className="mt-3 h-3 overflow-hidden rounded-full bg-[#E7E1D8]"><div className="h-full bg-brand" style={{ width: `${pct}%` }} /></div>
                      <div className="mt-1.5 text-base text-ink-muted">{done} of {total} points done</div>
                    </>
                  )}
                </button>
              );
            })}
          </aside>

          <section className={`${CARD} p-5`}>
            {selected && run ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[1.25rem] font-bold">{selected.title}</h2>
                  <div className="flex items-center gap-3">
                    <span className="text-base font-bold">{done} / {total}</span>
                    {role && CAN_MANAGE.includes(role) && (
                      <button type="button" onClick={archive} className="min-h-[44px] rounded-[12px] border border-line px-3 text-base font-bold text-ink-secondary hover:bg-surface">Archive</button>
                    )}
                  </div>
                </div>

                {/* Phone: one point at a time */}
                {cur && (
                  <div className="mt-4 space-y-4 md:hidden">
                    <div>
                      <div className="flex justify-between text-base font-bold"><span>Point {Math.min(idx, items.length - 1) + 1} of {items.length}</span><span className="text-success">{done} done</span></div>
                      <div className="mt-2 h-3 overflow-hidden rounded-full bg-[#E7E1D8]"><div className="h-full bg-brand" style={{ width: `${pct}%` }} /></div>
                    </div>
                    <div className="rounded-[16px] border border-line bg-[#FFF1E6] p-5 text-[1.25rem] font-bold leading-snug">{cur.text}</div>
                    <button onClick={() => pickOk(cur.id)} className={`${okBtn(isChecked(cur.id))} !min-h-[96px] w-full !text-[1.25rem]`}>✓ Yes, OK</button>
                    <button onClick={() => pickProblem(cur.id)} className={`${badBtn(cur.id in problems)} !min-h-[96px] w-full !text-[1.25rem]`}>No, problem</button>
                    {cur.id in problems && (
                      <input aria-label="What is the problem?" placeholder="What is the problem?" value={problems[cur.id]} onChange={(e) => setProblems({ ...problems, [cur.id]: e.target.value })} className={INPUT} />
                    )}
                    <div className="flex gap-3">
                      <button disabled={idx === 0} onClick={() => setIdx(idx - 1)} className={`${BTN_OUTLINE} flex-1`}>‹ Previous</button>
                      <button disabled={idx >= items.length - 1} onClick={() => setIdx(idx + 1)} className={`${BTN_PRIMARY} flex-1`}>Next ›</button>
                    </div>
                    {/* TODO(backend): "Add photo" needs an upload field on checklist items. */}
                  </div>
                )}

                {/* Desktop: all points */}
                <ul className="mt-4 hidden space-y-3 md:block">
                  {items.map((item, n) => {
                    const bad = item.id in problems;
                    return (
                      <li key={item.id} className={`rounded-[12px] border-2 p-4 ${bad ? "border-[#FCA5A5] bg-[#FEE2E2]" : "border-line bg-white"}`}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="min-w-0 flex-1 text-base font-bold">{n + 1}. {item.text}</span>
                          <div className="flex gap-2">
                            <button onClick={() => pickOk(item.id)} aria-pressed={isChecked(item.id)} className={okBtn(isChecked(item.id))}>✓ OK</button>
                            <button onClick={() => pickProblem(item.id)} aria-pressed={bad} className={badBtn(bad)}>{bad ? "! Problem" : "Problem"}</button>
                          </div>
                        </div>
                        {bad && (
                          <div className="mt-3 flex flex-wrap gap-3">
                            <input aria-label="What is the problem?" placeholder="What is the problem?" value={problems[item.id]} onChange={(e) => setProblems({ ...problems, [item.id]: e.target.value })} className={`${INPUT} min-w-0 flex-1`} />
                            <button type="button" disabled className={`${BTN_OUTLINE} opacity-60`}>Add photo</button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-base text-ink-muted">Saved automatically</span>
                  {/* TODO(backend): no submit endpoint; each OK is already saved when you tap it. */}
                </div>
              </>
            ) : (
              <Empty title="Select a checklist" />
            )}
          </section>
        </div>
      )}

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
        {err && <p className="text-base text-danger">{err}</p>}
      </div>
    </Modal>
  );
}
