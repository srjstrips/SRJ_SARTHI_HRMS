"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiJson, authFetch } from "@/lib/api";
import { toast } from "@/lib/toast";

interface Sop {
  id: number; title: string; sopNo: string; sopDepartment: string; hodApproval: string;
  issueNo?: string | null; revisionNo?: string | null;
  issueDate?: string | null; reviewDate?: string | null; effectiveDate?: string | null;
  purposeObjective: string; scopeText: string; referenceStandard?: string | null; flowchartText?: string | null;
  definitionsJson?: { term: string; meaning: string }[] | null;
  raciJson?: { activity: string; responsible: string; accountable: string; consulted: string; informed: string }[] | null;
  procedureJson?: { srNo: number; what: string; why: string; who: string; when: string; where: string; how: string; tools: string }[] | null;
  hodRemark?: string | null; directorRemark?: string | null;
  owner: { id: number; name: string }; hod?: { name: string } | null; director?: { name: string } | null;
  createdAt: string;
}

const LABEL: Record<string, string> = {
  draft: "Draft", submitted: "Awaiting HOD", reviewed: "Awaiting Director",
  approved: "Approved", hod_rejected: "Rejected by HOD", director_rejected: "Rejected by Director",
};
const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString() : null);

export default function SopDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [sop, setSop] = useState<Sop | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    apiJson<Sop>(`/sops/${id}`).then(setSop).catch((e) => setErr((e as Error).message)).finally(() => setLoading(false));
  }, [id]);

  async function openPdf() {
    setDownloading(true);
    try {
      const res = await authFetch(`/sops/${id}/pdf`);
      if (!res.ok) throw new Error("Download failed");
      window.open(URL.createObjectURL(await res.blob()), "_blank");
    } catch (e) { toast.error((e as Error).message); } finally { setDownloading(false); }
  }

  if (loading) return <div className="py-20 text-center text-ink-muted">Loading…</div>;
  if (!sop) return <div className="py-20 text-center text-ink-muted">{err ?? "SOP not found"}</div>;

  const dates: [string, string | null][] = [
    ["Issue date", fmt(sop.issueDate) ?? null], ["Review date", fmt(sop.reviewDate) ?? null], ["Effective date", fmt(sop.effectiveDate) ?? null],
  ];

  return (
    <div className="p-6 max-w-3xl space-y-4">
      <a href="/sops" className="text-[1.125rem] text-ink-muted hover:text-ink">← SOPs</a>

      <div className="rounded-card border border-line bg-card p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[1.125rem] font-mono text-ink-muted">
              {sop.sopNo}{sop.issueNo ? ` · Issue ${sop.issueNo}` : ""}{sop.revisionNo ? ` · Rev ${sop.revisionNo}` : ""}
            </p>
            <h1 className="mt-1 text-[1.5rem] font-semibold text-ink">{sop.title}</h1>
            <p className="mt-1 text-[1.125rem] text-ink-muted">{sop.sopDepartment} · {sop.owner?.name} · {new Date(sop.createdAt).toLocaleDateString()}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className="rounded-full bg-surface px-3 py-1 text-[1.125rem] font-medium text-ink-secondary">{LABEL[sop.hodApproval] ?? sop.hodApproval}</span>
            <button onClick={openPdf} disabled={downloading}
              className="rounded-lg border border-line px-4 py-2 text-[1.125rem] font-medium text-ink-secondary hover:bg-surface-hover disabled:opacity-50">
              {downloading ? "Generating…" : "Open PDF"}
            </button>
          </div>
        </div>

        <div><p className="text-[1.125rem] text-ink-muted mb-1">Purpose / Objective</p><p className="text-[1.125rem] text-ink-secondary whitespace-pre-wrap">{sop.purposeObjective}</p></div>
        <div><p className="text-[1.125rem] text-ink-muted mb-1">Scope</p><p className="text-[1.125rem] text-ink-secondary whitespace-pre-wrap">{sop.scopeText}</p></div>

        <div className="grid grid-cols-3 gap-3 text-[1.125rem]">
          {dates.filter(([, v]) => v).map(([l, v]) => (
            <div key={l}><p className="text-[1.125rem] text-ink-muted">{l}</p><p className="text-ink">{v}</p></div>
          ))}
        </div>
        {sop.referenceStandard && <div><p className="text-[1.125rem] text-ink-muted mb-1">Reference standards</p><p className="text-[1.125rem] text-ink-secondary">{sop.referenceStandard}</p></div>}
        {sop.flowchartText && <div><p className="text-[1.125rem] text-ink-muted mb-1">Flowchart</p><p className="text-[1.125rem] text-ink-secondary whitespace-pre-wrap">{sop.flowchartText}</p></div>}

        {!!sop.definitionsJson?.length && (
          <div className="border-t border-line pt-3">
            <p className="text-[1.125rem] font-medium text-ink-muted mb-2">Definitions</p>
            {sop.definitionsJson.map((d, i) => <p key={i} className="text-[1.125rem] text-ink-secondary"><b>{d.term}:</b> {d.meaning}</p>)}
          </div>
        )}
        {!!sop.procedureJson?.length && (
          <div className="border-t border-line pt-3">
            <p className="text-[1.125rem] font-medium text-ink-muted mb-2">Procedure</p>
            <div className="space-y-2">
              {sop.procedureJson.map((p, i) => (
                <div key={i} className="text-[1.125rem]">
                  <p className="font-medium text-ink">{p.srNo}. {p.what}</p>
                  <p className="text-[1.125rem] text-ink-muted">Why: {p.why} · Who: {p.who} · When: {p.when} · Where: {p.where} · How: {p.how}{p.tools ? ` · Tools: ${p.tools}` : ""}</p>
                </div>
              ))}
            </div>
          </div>
        )}
        {!!sop.raciJson?.length && (
          <div className="border-t border-line pt-3">
            <p className="text-[1.125rem] font-medium text-ink-muted mb-2">RACI</p>
            {sop.raciJson.map((r, i) => (
              <p key={i} className="text-[1.125rem] text-ink-secondary"><b>{r.activity}</b> — R: {r.responsible} · A: {r.accountable} · C: {r.consulted} · I: {r.informed}</p>
            ))}
          </div>
        )}
        {(sop.hod || sop.hodRemark) && (
          <div className="border-t border-line pt-3"><p className="text-[1.125rem] font-medium text-ink-muted mb-1">HOD</p><p className="text-[1.125rem] text-ink">{sop.hod?.name ?? "—"}</p>{sop.hodRemark && <p className="text-[1.125rem] text-ink-secondary">Remark: {sop.hodRemark}</p>}</div>
        )}
        {(sop.director || sop.directorRemark) && (
          <div className="border-t border-line pt-3"><p className="text-[1.125rem] font-medium text-ink-muted mb-1">Director</p><p className="text-[1.125rem] text-ink">{sop.director?.name ?? "—"}</p>{sop.directorRemark && <p className="text-[1.125rem] text-ink-secondary">Remark: {sop.directorRemark}</p>}</div>
        )}
      </div>
    </div>
  );
}
