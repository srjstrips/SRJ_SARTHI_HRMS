"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson, authFetch } from "@/lib/api";
import { KaizenCreateSchema, uploadWithPresign } from "@sarthi/shared";
import { Button, Input, Textarea, Select, Field } from "@/components/ui";
import { CARD, PageTitle } from "@/components/kit";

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
    categories: [] as string[], categoryOther: "",
    benefits: [] as string[], benefitOther: "",
    ideaTitle: "", descriptionOfIdea: "", benefitsDetails: "",
    supportingDataNote: "", implementationSuggestions: "",
    additionalComments: "", signatureName: "",
    submittedDate: new Date().toISOString().slice(0, 10),
    contactNumber: "", isOriginal: true,
    teamVisibility: "team" as "private" | "team" | "public",
  });

  const toggle = (list: string[], val: string) => list.includes(val) ? list.filter((x) => x !== val) : [...list, val];

  async function submit() {
    setErr(null);
    const parsed = KaizenCreateSchema.safeParse(form);
    if (!parsed.success) { setErr(parsed.error.issues[0].message); return; }
    setBusy(true);
    try {
      const uploaded = [];
      for (const f of files) {
        uploaded.push(await uploadWithPresign(f, f.name, f.type || "application/octet-stream", f.size, "kaizen", (p: string, i?: RequestInit) => authFetch(p, i)));
      }
      await apiJson("/kaizen", { method: "POST", body: JSON.stringify({ ...parsed.data, attachments: uploaded, externals: [] }) });
      router.push("/kaizen");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <PageTitle title="Share a new idea" subtitle="Tell us the problem and your idea. Fill every box." />
      <div className={`${CARD} space-y-6 p-5 sm:p-6`}>
        <div>
          <p className="mb-2 text-[1.1875rem] font-bold">Categories</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <Button key={c.v} type="button" variant={form.categories.includes(c.v) ? "primary" : "secondary"} size="lg" onClick={() => setForm({ ...form, categories: toggle(form.categories, c.v) })}>
                {c.label}
              </Button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[1.1875rem] font-bold">Potential benefits</p>
          <div className="flex flex-wrap gap-2">
            {BENEFITS.map((b) => (
              <Button key={b.v} type="button" variant={form.benefits.includes(b.v) ? "primary" : "secondary"} size="lg" onClick={() => setForm({ ...form, benefits: toggle(form.benefits, b.v) })}>
                {b.label}
              </Button>
            ))}
          </div>
        </div>

        <Field label="Idea title"><Input value={form.ideaTitle} onChange={(e) => setForm({ ...form, ideaTitle: e.target.value })} /></Field>
        <Field label="Description of idea"><Textarea rows={4} value={form.descriptionOfIdea} onChange={(e) => setForm({ ...form, descriptionOfIdea: e.target.value })} /></Field>
        <Field label="Benefits details"><Textarea rows={3} value={form.benefitsDetails} onChange={(e) => setForm({ ...form, benefitsDetails: e.target.value })} /></Field>
        <Field label="Implementation suggestions"><Textarea rows={3} value={form.implementationSuggestions} onChange={(e) => setForm({ ...form, implementationSuggestions: e.target.value })} /></Field>
        <Field label="Additional comments (optional)"><Textarea rows={2} value={form.additionalComments} onChange={(e) => setForm({ ...form, additionalComments: e.target.value })} /></Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Signature name"><Input value={form.signatureName} onChange={(e) => setForm({ ...form, signatureName: e.target.value })} /></Field>
          <Field label="Contact (10 digits)"><Input value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value.replace(/\D/g, "").slice(0, 10) })} /></Field>
        </div>

        <label className="flex items-center gap-2 text-[1.125rem]">
          <input type="checkbox" checked={form.isOriginal} onChange={(e) => setForm({ ...form, isOriginal: e.target.checked })} className="h-6 w-6 accent-brand" />
          I confirm this is my original work
        </label>

        <Field label="Team visibility">
          <Select value={form.teamVisibility} onChange={(e) => setForm({ ...form, teamVisibility: e.target.value as typeof form.teamVisibility })}>
            <option value="private">Private (only me)</option>
            <option value="team">Team (my department)</option>
            <option value="public">Public (everyone)</option>
          </Select>
        </Field>

        {/* TODO(backend): voice input ("Speak instead of typing") not available yet. */}
        <Field label="Attachments">
          <input type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} className="text-[1.0625rem]" />
          {files.length > 0 && (
            <ul className="mt-2 text-[1rem] text-ink-muted">
              {files.map((f) => <li key={f.name}>{f.name} · {(f.size / 1024).toFixed(0)} KB</li>)}
            </ul>
          )}
        </Field>

        {err && <p className="text-[1.0625rem] font-bold text-danger">{err}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => router.back()}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Sending…" : "Send idea to my HOD"}</Button>
        </div>
      </div>
    </div>
  );
}
