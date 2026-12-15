"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiJson } from "@/lib/api";

interface Kaizen {
  id: number; refId: string; title: string; description: string;
  status: string; category: string; beforeImageUrl: string | null; afterImageUrl: string | null;
  createdAt: string; decidedAt: string | null;
  submittedBy: { name: string };
  hod?: { name: string };
  hodRemark: string | null;
}

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-50 text-yellow-700",
  approved: "bg-green-50 text-green-700",
  rejected: "bg-red-50 text-red-600",
  implemented: "bg-blue-50 text-blue-700",
};

export default function KaizenDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [kaizen, setKaizen] = useState<Kaizen | null>(null);
  const [loading, setLoading] = useState(true);
  const [remark, setRemark] = useState("");
  const [decideBusy, setDecideBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await apiJson<Kaizen>(`/kaizen/${id}`);
      setKaizen(data);
    } catch { /* ignore */ } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [id]);

  async function decide(approved: boolean) {
    setDecideBusy(true);
    try {
      await apiJson(`/kaizen/${id}/hod-decide`, { method: "POST", body: JSON.stringify({ approved, remark }) });
      await load();
    } catch { /* ignore */ } finally { setDecideBusy(false); }
  }

  if (loading) return <div className="py-20 text-center text-ink-muted">Loading…</div>;
  if (!kaizen) return <div className="py-20 text-center text-ink-muted">Kaizen not found</div>;

  return (
    <div className="p-6 max-w-3xl space-y-4">
      <a href="/kaizen" className="text-sm text-ink-muted hover:text-ink">← Kaizen</a>

      <div className="rounded-card border border-line bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-ink-muted">{kaizen.refId}</p>
            <h1 className="mt-1 text-xl font-semibold text-ink">{kaizen.title}</h1>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${STATUS_COLORS[kaizen.status] ?? "bg-surface text-ink-secondary"}`}>
            {kaizen.status}
          </span>
        </div>

        <p className="mt-4 text-sm text-ink-secondary whitespace-pre-wrap">{kaizen.description}</p>

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          {[
            ["Submitted By", kaizen.submittedBy?.name],
            ["Category", kaizen.category],
            ["Submitted On", new Date(kaizen.createdAt).toLocaleDateString()],
            ["HOD Decision By", kaizen.hod?.name ?? "—"],
            ["HOD Remark", kaizen.hodRemark ?? "—"],
            ["Decided On", kaizen.decidedAt ? new Date(kaizen.decidedAt).toLocaleDateString() : "—"],
          ].map(([label, value]) => (
            <div key={label as string}>
              <p className="text-xs text-ink-muted">{label}</p>
              <p className="text-ink">{value}</p>
            </div>
          ))}
        </div>

        {(kaizen.beforeImageUrl || kaizen.afterImageUrl) && (
          <div className="mt-4 flex gap-4">
            {kaizen.beforeImageUrl && (
              <div className="flex-1">
                <p className="mb-1 text-xs font-medium text-ink-muted">Before</p>
                <img src={kaizen.beforeImageUrl} alt="Before" className="rounded-lg border border-line object-cover w-full max-h-48" />
              </div>
            )}
            {kaizen.afterImageUrl && (
              <div className="flex-1">
                <p className="mb-1 text-xs font-medium text-ink-muted">After</p>
                <img src={kaizen.afterImageUrl} alt="After" className="rounded-lg border border-line object-cover w-full max-h-48" />
              </div>
            )}
          </div>
        )}
      </div>

      {kaizen.status === "pending" && (
        <div className="rounded-card border border-line bg-card p-4 space-y-3">
          <h2 className="font-medium text-ink">HOD Decision</h2>
          <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={2} placeholder="Add remark (optional)…"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500" />
          <div className="flex gap-2">
            <button onClick={() => decide(true)} disabled={decideBusy}
              className="rounded-lg bg-green-500 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 disabled:opacity-50">
              {decideBusy ? "…" : "Approve"}
            </button>
            <button onClick={() => decide(false)} disabled={decideBusy}
              className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-50">
              {decideBusy ? "…" : "Reject"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
