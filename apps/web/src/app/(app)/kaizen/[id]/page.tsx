"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";

interface KaizenDetail {
  id: number; refId: string; ideaTitle: string; descriptionOfIdea: string;
  benefitsDetails: string; implementationSuggestions: string;
  categoriesJson: string[]; benefitsJson: string[]; categoryOther?: string; benefitOther?: string;
  supportingDataNote?: string; additionalComments?: string;
  signatureName: string; contactNumber: string; isOriginal: boolean;
  teamVisibility: string; status: string;
  submittedDate: string; createdAt: string;
  owner: { id: number; name: string };
  hod?: { id: number; name: string } | null;
  hodRemark?: string | null; hodDecidedAt?: string | null;
  director?: { id: number; name: string } | null;
  directorRemark?: string | null; directorDecidedAt?: string | null;
  attachments: { id: number; fileName: string; filePath: string }[];
  externalContributors: { id: number; name: string; role?: string | null; email?: string | null }[];
}

const STATUS_COLORS: Record<string, string> = {
  submitted: "bg-yellow-50 text-yellow-700",
  hod_approved: "bg-blue-50 text-blue-700",
  hod_rejected: "bg-red-50 text-red-600",
  director_approved: "bg-green-50 text-green-700",
  director_rejected: "bg-red-50 text-red-600",
};

const STATUS_LABELS: Record<string, string> = {
  submitted: "Submitted",
  hod_approved: "HOD Approved",
  hod_rejected: "HOD Rejected",
  director_approved: "Director Approved",
  director_rejected: "Director Rejected",
};

export default function KaizenDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [kaizen, setKaizen] = useState<KaizenDetail | null>(null);
  const [myRole, setMyRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await apiJson<KaizenDetail>(`/kaizen/${id}`);
      setKaizen(data);
    } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => {
    // Role is stored at login under "role" (there is no "token" key).
    setMyRole(localStorage.getItem("role") ?? "");
  }, []);

  useEffect(() => { load(); }, [id]);

  async function hodDecide(approved: boolean) {
    setBusy(true);
    try {
      await apiJson(`/kaizen/${id}/hod-decide`, { method: "POST", body: JSON.stringify({ approved, remark }) });
      await load();
      setRemark("");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  async function directorDecide(approved: boolean) {
    setBusy(true);
    try {
      await apiJson(`/kaizen/${id}/director-approve`, { method: "POST", body: JSON.stringify({ approved, remark }) });
      await load();
      setRemark("");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  if (loading) return <div className="py-20 text-center text-ink-muted">Loading…</div>;
  if (!kaizen) return <div className="py-20 text-center text-ink-muted">Kaizen not found</div>;

  const isHod = myRole === "hod" || myRole === "sub_hod";
  const isDirector = myRole === "director" || myRole === "super_admin";

  return (
    <div className="p-6 max-w-3xl space-y-4">
      <a href="/kaizen" className="text-[1.125rem] text-ink-muted hover:text-ink">← Kaizen</a>

      <div className="rounded-card border border-line bg-card p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[1.125rem] font-mono text-ink-muted">{kaizen.refId}</p>
            <h1 className="mt-1 text-[1.5rem] font-semibold text-ink">{kaizen.ideaTitle}</h1>
          </div>
          <span className={`rounded-full px-3 py-1 text-[1.125rem] font-medium ${STATUS_COLORS[kaizen.status] ?? "bg-surface text-ink-secondary"}`}>
            {STATUS_LABELS[kaizen.status] ?? kaizen.status}
          </span>
        </div>

        <p className="text-[1.125rem] text-ink-secondary whitespace-pre-wrap">{kaizen.descriptionOfIdea}</p>

        <div className="grid grid-cols-2 gap-3 text-[1.125rem]">
          {[
            ["Submitted By", kaizen.owner?.name],
            ["Submitted On", new Date(kaizen.submittedDate).toLocaleDateString()],
            ["Contact", kaizen.contactNumber],
            ["Signature", kaizen.signatureName],
            ["Categories", kaizen.categoriesJson?.join(", ")],
            ["Benefits", kaizen.benefitsJson?.join(", ")],
          ].map(([label, value]) => (
            <div key={label as string}>
              <p className="text-[1.125rem] text-ink-muted">{label}</p>
              <p className="text-ink">{value || "—"}</p>
            </div>
          ))}
        </div>

        {kaizen.benefitsDetails && (
          <div>
            <p className="text-[1.125rem] text-ink-muted mb-1">Benefits Details</p>
            <p className="text-[1.125rem] text-ink-secondary whitespace-pre-wrap">{kaizen.benefitsDetails}</p>
          </div>
        )}

        {kaizen.implementationSuggestions && (
          <div>
            <p className="text-[1.125rem] text-ink-muted mb-1">Implementation Suggestions</p>
            <p className="text-[1.125rem] text-ink-secondary whitespace-pre-wrap">{kaizen.implementationSuggestions}</p>
          </div>
        )}

        {kaizen.hod && (
          <div className="border-t border-line pt-3">
            <p className="text-[1.125rem] font-medium text-ink-muted mb-1">HOD Decision</p>
            <p className="text-[1.125rem] text-ink">By {kaizen.hod.name} · {kaizen.hodDecidedAt ? new Date(kaizen.hodDecidedAt).toLocaleDateString() : "—"}</p>
            {kaizen.hodRemark && <p className="text-[1.125rem] text-ink-secondary mt-1">Remark: {kaizen.hodRemark}</p>}
          </div>
        )}

        {kaizen.director && (
          <div className="border-t border-line pt-3">
            <p className="text-[1.125rem] font-medium text-ink-muted mb-1">Director Decision</p>
            <p className="text-[1.125rem] text-ink">By {kaizen.director.name} · {kaizen.directorDecidedAt ? new Date(kaizen.directorDecidedAt).toLocaleDateString() : "—"}</p>
            {kaizen.directorRemark && <p className="text-[1.125rem] text-ink-secondary mt-1">Remark: {kaizen.directorRemark}</p>}
          </div>
        )}

        {kaizen.externalContributors?.length > 0 && (
          <div className="border-t border-line pt-3">
            <p className="text-[1.125rem] font-medium text-ink-muted mb-2">External Contributors</p>
            <ul className="space-y-1">
              {kaizen.externalContributors.map((ec) => (
                <li key={ec.id} className="text-[1.125rem] text-ink-secondary">
                  {ec.name}{ec.role ? ` · ${ec.role}` : ""}{ec.email ? ` · ${ec.email}` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}

        {kaizen.attachments?.length > 0 && (
          <div className="border-t border-line pt-3">
            <p className="text-[1.125rem] font-medium text-ink-muted mb-2">Attachments</p>
            <ul className="space-y-1">
              {kaizen.attachments.map((a) => (
                <li key={a.id} className="text-[1.125rem] text-brand-600 underline">
                  <a href={`/api/uploads/${a.filePath}`} target="_blank" rel="noreferrer">{a.fileName}</a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* HOD Decision Panel */}
      {isHod && kaizen.status === "submitted" && (
        <div className="rounded-card border border-line bg-card p-4 space-y-3">
          <h2 className="font-medium text-ink">HOD Decision</h2>
          <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={2}
            placeholder="Add remark (optional)…"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500" />
          <div className="flex gap-2">
            <button onClick={() => hodDecide(true)} disabled={busy}
              className="rounded-lg bg-green-500 px-4 py-2 text-[1.125rem] font-medium text-white hover:bg-green-600 disabled:opacity-50">
              {busy ? "…" : "Approve"}
            </button>
            <button onClick={() => hodDecide(false)} disabled={busy}
              className="rounded-lg bg-red-500 px-4 py-2 text-[1.125rem] font-medium text-white hover:bg-red-600 disabled:opacity-50">
              {busy ? "…" : "Reject"}
            </button>
          </div>
        </div>
      )}

      {/* Director Decision Panel */}
      {isDirector && kaizen.status === "hod_approved" && (
        <div className="rounded-card border border-line bg-card p-4 space-y-3">
          <h2 className="font-medium text-ink">Director Decision</h2>
          <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={2}
            placeholder="Add remark (optional)…"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[1.125rem] text-ink focus:outline-none focus:ring-2 focus:ring-brand-500" />
          <div className="flex gap-2">
            <button onClick={() => directorDecide(true)} disabled={busy}
              className="rounded-lg bg-green-500 px-4 py-2 text-[1.125rem] font-medium text-white hover:bg-green-600 disabled:opacity-50">
              {busy ? "…" : "Final Approve"}
            </button>
            <button onClick={() => directorDecide(false)} disabled={busy}
              className="rounded-lg bg-red-500 px-4 py-2 text-[1.125rem] font-medium text-white hover:bg-red-600 disabled:opacity-50">
              {busy ? "…" : "Reject"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
