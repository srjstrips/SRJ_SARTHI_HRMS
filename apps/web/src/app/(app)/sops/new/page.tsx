"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiJson, authFetch } from "@/lib/api";
import { SopCreateSchema, uploadWithPresign } from "@sarthi/shared";
import { Button, Card, Input, Textarea, Field, PageHeader } from "@/components/ui";

export default function NewSopPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"form" | "import">("form");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: "", sopDepartment: "", sopNo: "", issueNo: "", revisionNo: "",
    purposeObjective: "", scopeText: "", referenceStandard: "",
  });
  const [file, setFile] = useState<File | null>(null);

  async function saveDraft(submit: boolean) {
    setErr(null);
    const parsed = SopCreateSchema.safeParse(form);
    if (!parsed.success) { setErr(parsed.error.issues[0].message); return; }
    setBusy(true);
    try { await apiJson("/sops", { method: "POST", body: JSON.stringify({ ...parsed.data, submit }) }); router.push("/sops"); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function importFile() {
    setErr(null);
    if (!file) return setErr("Pick a file");
    if (!form.sopDepartment || !form.sopNo) return setErr("Department and SOP No are required");
    setBusy(true);
    try {
      const uploaded = await uploadWithPresign(file, file.name, file.type || "application/octet-stream", file.size, "sop", (p: string, i?: RequestInit) => authFetch(p, i));
      await apiJson("/sops/import", { method: "POST", body: JSON.stringify({ title: file.name, department: form.sopDepartment, sopNo: form.sopNo, pdfKey: uploaded.key }) });
      router.push("/sops");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="New SOP" subtitle="Create a Standard Operating Procedure" />

      <div className="flex gap-2">
        <Button variant={mode === "form" ? "primary" : "secondary"} size="sm" onClick={() => setMode("form")}>Fill form</Button>
        <Button variant={mode === "import" ? "primary" : "secondary"} size="sm" onClick={() => setMode("import")}>Import file</Button>
      </div>

      <Card className="p-6 space-y-4">
        {mode === "form" ? (
          <>
            <Field label="SOP title"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="SOP No"><Input value={form.sopNo} onChange={(e) => setForm({ ...form, sopNo: e.target.value })} /></Field>
              <Field label="Department"><Input value={form.sopDepartment} onChange={(e) => setForm({ ...form, sopDepartment: e.target.value })} /></Field>
              <Field label="Issue No"><Input value={form.issueNo} onChange={(e) => setForm({ ...form, issueNo: e.target.value })} /></Field>
            </div>
            <Field label="Purpose / Objective"><Textarea rows={3} value={form.purposeObjective} onChange={(e) => setForm({ ...form, purposeObjective: e.target.value })} /></Field>
            <Field label="Scope"><Textarea rows={3} value={form.scopeText} onChange={(e) => setForm({ ...form, scopeText: e.target.value })} /></Field>
            <Field label="Reference standards (optional)"><Input value={form.referenceStandard} onChange={(e) => setForm({ ...form, referenceStandard: e.target.value })} /></Field>
            {err && <p className="text-[1.125rem] text-danger">{err}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={busy} onClick={() => saveDraft(false)}>Save draft</Button>
              <Button disabled={busy} onClick={() => saveDraft(true)}>Submit for review</Button>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="SOP No"><Input value={form.sopNo} onChange={(e) => setForm({ ...form, sopNo: e.target.value })} /></Field>
              <Field label="Department"><Input value={form.sopDepartment} onChange={(e) => setForm({ ...form, sopDepartment: e.target.value })} /></Field>
            </div>
            <Field label="File (PDF, DOC, DOCX, XLS, XLSX — max 10 MB)">
              <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-[1.125rem]" />
            </Field>
            {err && <p className="text-[1.125rem] text-danger">{err}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => router.back()}>Cancel</Button>
              <Button disabled={busy} onClick={importFile}>{busy ? "Uploading…" : "Upload and submit"}</Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
