"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson, authFetch } from "@/lib/api";
import { KaizenCreateSchema, uploadWithPresign } from "@sarthi/shared";

const CATEGORIES = [
  { v: "cost_reduction", label: "Cost Reduction" },
  { v: "process_improvement", label: "Process Improvement" },
  { v: "safety_enhancement", label: "Safety Enhancement" },
  { v: "quality_improvement", label: "Quality Improvement" },
  { v: "other", label: "Other" },
] as const;

const BENEFITS = [
  { v: "cost_savings", label: "Cost Savings" },
  { v: "increased_efficiency", label: "Increased Efficiency" },
  { v: "improved_safety", label: "Improved Safety" },
  { v: "enhanced_quality", label: "Enhanced Quality" },
  { v: "other", label: "Other" },
] as const;

export default function NewKaizenPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);

  const [form, setForm] = useState({
    categories: [] as string[],
    categoryOther: "",
    benefits: [] as string[],
    benefitOther: "",
    ideaTitle: "",
    descriptionOfIdea: "",
    benefitsDetails: "",
    supportingDataNote: "",
    implementationSuggestions: "",
    additionalComments: "",
    signatureName: "",
    submittedDate: new Date().toISOString().slice(0, 10),
    contactNumber: "",
    isOriginal: true,
    teamVisibility: "team" as "private" | "team" | "public",
  });

  function toggle(list: string[], val: string): string[] {
    return list.includes(val) ? list.filter((x) => x !== val) : [...list, val];
  }

  async function submit() {
    setErr(null);
    const parsed = KaizenCreateSchema.safeParse(form);
    if (!parsed.success) {
      setErr(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      const uploaded = [];
      for (const f of files) {
        const u = await uploadWithPresign(
          f,
          f.name,
          f.type || "application/octet-stream",
          f.size,
          "kaizen",
          (p, i) => authFetch(p, i),
        );
        uploaded.push(u);
      }
      await apiJson("/kaizen", {
        method: "POST",
        body: JSON.stringify({ ...parsed.data, attachments: uploaded, externals: [] }),
      });
      router.push("/kaizen");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-8">
      <h1 className="text-2xl font-bold">New Kaizen</h1>

      <div className="mt-6 space-y-4">
        <div>
          <p className="mb-2 text-sm font-medium">Categories</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c.v}
                type="button"
                onClick={() => setForm({ ...form, categories: toggle(form.categories, c.v) })}
                className={`rounded border px-3 py-1 text-sm ${form.categories.includes(c.v) ? "bg-slate-900 text-white" : ""}`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">Potential benefits</p>
          <div className="flex flex-wrap gap-2">
            {BENEFITS.map((b) => (
              <button
                key={b.v}
                type="button"
                onClick={() => setForm({ ...form, benefits: toggle(form.benefits, b.v) })}
                className={`rounded border px-3 py-1 text-sm ${form.benefits.includes(b.v) ? "bg-slate-900 text-white" : ""}`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        <input className="w-full rounded border px-3 py-2" placeholder="Idea title" value={form.ideaTitle} onChange={(e) => setForm({ ...form, ideaTitle: e.target.value })} />
        <textarea className="w-full rounded border px-3 py-2" rows={4} placeholder="Description of idea" value={form.descriptionOfIdea} onChange={(e) => setForm({ ...form, descriptionOfIdea: e.target.value })} />
        <textarea className="w-full rounded border px-3 py-2" rows={3} placeholder="Benefits details" value={form.benefitsDetails} onChange={(e) => setForm({ ...form, benefitsDetails: e.target.value })} />
        <textarea className="w-full rounded border px-3 py-2" rows={3} placeholder="Implementation suggestions" value={form.implementationSuggestions} onChange={(e) => setForm({ ...form, implementationSuggestions: e.target.value })} />
        <textarea className="w-full rounded border px-3 py-2" rows={2} placeholder="Additional comments (optional)" value={form.additionalComments} onChange={(e) => setForm({ ...form, additionalComments: e.target.value })} />

        <div className="grid grid-cols-2 gap-3">
          <input className="rounded border px-3 py-2" placeholder="Signature name" value={form.signatureName} onChange={(e) => setForm({ ...form, signatureName: e.target.value })} />
          <input className="rounded border px-3 py-2" placeholder="Contact (10 digits)" value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value.replace(/\D/g, "").slice(0, 10) })} />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.isOriginal} onChange={(e) => setForm({ ...form, isOriginal: e.target.checked })} />
          I confirm this is my original work
        </label>

        <div>
          <p className="mb-2 text-sm font-medium">Team visibility</p>
          <select className="rounded border px-3 py-2" value={form.teamVisibility} onChange={(e) => setForm({ ...form, teamVisibility: e.target.value as typeof form.teamVisibility })}>
            <option value="private">Private (only me)</option>
            <option value="team">Team (my department)</option>
            <option value="public">Public (everyone)</option>
          </select>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">Attachments</p>
          <input
            type="file"
            multiple
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
          {files.length > 0 && (
            <ul className="mt-2 text-xs text-slate-600">
              {files.map((f) => <li key={f.name}>{f.name} · {(f.size / 1024).toFixed(0)} KB</li>)}
            </ul>
          )}
        </div>

        <button
          disabled={busy}
          onClick={submit}
          className="rounded bg-slate-900 px-5 py-2 text-white disabled:opacity-50"
        >
          {busy ? "Submitting…" : "Submit kaizen"}
        </button>
      </div>

      {err && <p className="mt-4 text-sm text-red-600">{err}</p>}
    </main>
  );
}
