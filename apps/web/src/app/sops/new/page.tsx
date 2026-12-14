"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson, authFetch } from "@/lib/api";
import { SopCreateSchema, uploadWithPresign } from "@sarthi/shared";

export default function NewSopPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"form" | "import">("form");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: "",
    sopDepartment: "",
    sopNo: "",
    issueNo: "",
    revisionNo: "",
    purposeObjective: "",
    scopeText: "",
    referenceStandard: "",
  });
  const [file, setFile] = useState<File | null>(null);

  async function saveDraft(submit: boolean) {
    setErr(null);
    const parsed = SopCreateSchema.safeParse(form);
    if (!parsed.success) {
      setErr(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      await apiJson("/sops", {
        method: "POST",
        body: JSON.stringify({ ...parsed.data, submit }),
      });
      router.push("/sops");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function importFile() {
    setErr(null);
    if (!file) return setErr("Pick a file");
    if (!form.sopDepartment || !form.sopNo)
      return setErr("Department and SOP No are required");
    setBusy(true);
    try {
      const uploaded = await uploadWithPresign(
        file,
        file.name,
        file.type || "application/octet-stream",
        file.size,
        "sop",
        (p, i) => authFetch(p, i),
      );
      await apiJson("/sops/import", {
        method: "POST",
        body: JSON.stringify({
          title: file.name,
          department: form.sopDepartment,
          sopNo: form.sopNo,
          pdfKey: uploaded.key,
        }),
      });
      router.push("/sops");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-8">
      <h1 className="text-2xl font-bold">New SOP</h1>

      <div className="mt-4 flex gap-2">
        <button
          onClick={() => setMode("form")}
          className={`rounded px-3 py-1 text-sm ${mode === "form" ? "bg-slate-900 text-white" : "border"}`}
        >
          Fill form
        </button>
        <button
          onClick={() => setMode("import")}
          className={`rounded px-3 py-1 text-sm ${mode === "import" ? "bg-slate-900 text-white" : "border"}`}
        >
          Import file
        </button>
      </div>

      {mode === "form" && (
        <div className="mt-6 space-y-3">
          <input className="w-full rounded border px-3 py-2" placeholder="SOP title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div className="grid grid-cols-3 gap-3">
            <input className="rounded border px-3 py-2" placeholder="SOP No" value={form.sopNo} onChange={(e) => setForm({ ...form, sopNo: e.target.value })} />
            <input className="rounded border px-3 py-2" placeholder="Department" value={form.sopDepartment} onChange={(e) => setForm({ ...form, sopDepartment: e.target.value })} />
            <input className="rounded border px-3 py-2" placeholder="Issue No" value={form.issueNo} onChange={(e) => setForm({ ...form, issueNo: e.target.value })} />
          </div>
          <textarea className="w-full rounded border px-3 py-2" rows={3} placeholder="Purpose / Objective" value={form.purposeObjective} onChange={(e) => setForm({ ...form, purposeObjective: e.target.value })} />
          <textarea className="w-full rounded border px-3 py-2" rows={3} placeholder="Scope" value={form.scopeText} onChange={(e) => setForm({ ...form, scopeText: e.target.value })} />
          <input className="w-full rounded border px-3 py-2" placeholder="Reference standards (optional)" value={form.referenceStandard} onChange={(e) => setForm({ ...form, referenceStandard: e.target.value })} />
          <div className="flex gap-3">
            <button disabled={busy} onClick={() => saveDraft(false)} className="rounded border px-4 py-2">Save draft</button>
            <button disabled={busy} onClick={() => saveDraft(true)} className="rounded bg-slate-900 px-4 py-2 text-white">Submit for review</button>
          </div>
        </div>
      )}

      {mode === "import" && (
        <div className="mt-6 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input className="rounded border px-3 py-2" placeholder="SOP No" value={form.sopNo} onChange={(e) => setForm({ ...form, sopNo: e.target.value })} />
            <input className="rounded border px-3 py-2" placeholder="Department" value={form.sopDepartment} onChange={(e) => setForm({ ...form, sopDepartment: e.target.value })} />
          </div>
          <input
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <button disabled={busy} onClick={importFile} className="rounded bg-slate-900 px-4 py-2 text-white">
            {busy ? "Uploading…" : "Upload and submit"}
          </button>
        </div>
      )}

      {err && <p className="mt-4 text-sm text-red-600">{err}</p>}
    </main>
  );
}
