"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiJson } from "@/lib/api";

interface Sop {
  id: number; title: string; content: string; version: string;
  status: string; category: string; createdAt: string; updatedAt: string;
  author: { name: string };
  department?: { name: string };
}

export default function SopDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [sop, setSop] = useState<Sop | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const data = await apiJson<Sop>(`/sops/${id}`);
        setSop(data);
      } catch { /* ignore */ } finally { setLoading(false); }
    })();
  }, [id]);

  async function downloadPdf() {
    setDownloading(true);
    try {
      const res = await fetch(`/api/sops/${id}/pdf`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("accessToken")}` },
      });
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SOP-${sop?.title ?? id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) { alert((err as Error).message); } finally { setDownloading(false); }
  }

  if (loading) return <div className="py-20 text-center text-ink-muted">Loading…</div>;
  if (!sop) return <div className="py-20 text-center text-ink-muted">SOP not found</div>;

  return (
    <div className="p-6 max-w-3xl space-y-4">
      <a href="/sops" className="text-sm text-ink-muted hover:text-ink">← SOPs</a>

      <div className="rounded-card border border-line bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-ink">{sop.title}</h1>
              <span className="rounded-full bg-surface px-2 py-0.5 text-xs text-ink-muted">v{sop.version}</span>
            </div>
            <div className="mt-1 flex gap-3 text-xs text-ink-muted">
              <span>{sop.author?.name}</span>
              <span>{sop.department?.name}</span>
              <span>Updated {new Date(sop.updatedAt).toLocaleDateString()}</span>
            </div>
          </div>
          <button onClick={downloadPdf} disabled={downloading}
            className="flex items-center gap-2 rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-hover disabled:opacity-50">
            {downloading ? "Generating…" : "⬇ Download PDF"}
          </button>
        </div>

        <div className="mt-4 flex gap-2">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${sop.status === "published" ? "bg-green-50 text-green-700" : "bg-yellow-50 text-yellow-700"}`}>
            {sop.status}
          </span>
          {sop.category && (
            <span className="rounded-full bg-surface px-2 py-0.5 text-xs text-ink-secondary">{sop.category}</span>
          )}
        </div>

        <div className="mt-6 prose prose-sm max-w-none text-ink">
          <div className="whitespace-pre-wrap text-sm text-ink-secondary leading-relaxed">{sop.content}</div>
        </div>
      </div>
    </div>
  );
}
