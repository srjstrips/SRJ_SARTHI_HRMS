"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiJson, authFetch } from "@/lib/api";

type Sop = {
  id: number;
  title: string;
  sopNo: string;
  sopDepartment: string;
  hodApproval: string;
  owner: { id: number; name: string };
  hod: { id: number; name: string } | null;
  director: { id: number; name: string } | null;
  createdAt: string;
};

const BADGE: Record<string, string> = {
  draft: "bg-slate-200 text-slate-700",
  submitted: "bg-blue-100 text-blue-800",
  reviewed: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  hod_rejected: "bg-red-100 text-red-800",
  director_rejected: "bg-red-100 text-red-800",
};

export default function SopsPage() {
  const [sops, setSops] = useState<Sop[]>([]);
  const [role, setRole] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  async function load() {
    const data = await apiJson<Sop[]>("/sops");
    setSops(data);
  }

  useEffect(() => {
    setRole(localStorage.getItem("role"));
    load().catch((e) => alert(e.message));
  }, []);

  async function decide(
    id: number,
    kind: "hod" | "director",
    decision: "approve" | "reject",
  ) {
    const remark =
      decision === "reject" ? prompt("Rejection reason?") ?? "" : undefined;
    setBusy(id);
    try {
      await apiJson(`/sops/${id}/${kind}-decision`, {
        method: "POST",
        body: JSON.stringify({ decision, remark }),
      });
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function openPdf(id: number) {
    const res = await authFetch(`/sops/${id}/pdf`);
    const blob = await res.blob();
    window.open(URL.createObjectURL(blob), "_blank");
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">SOPs</h1>
        <Link
          href="/sops/new"
          className="rounded bg-slate-900 px-4 py-2 text-sm text-white"
        >
          + New SOP
        </Link>
      </div>

      <div className="mt-6 overflow-hidden rounded border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-100">
            <tr>
              <th className="px-3 py-2 text-left">SOP No</th>
              <th className="px-3 py-2 text-left">Title</th>
              <th className="px-3 py-2 text-left">Dept</th>
              <th className="px-3 py-2 text-left">Owner</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sops.map((s) => (
              <tr key={s.id} className="border-t border-slate-200">
                <td className="px-3 py-2 font-mono text-xs">{s.sopNo}</td>
                <td className="px-3 py-2">{s.title}</td>
                <td className="px-3 py-2">{s.sopDepartment}</td>
                <td className="px-3 py-2">{s.owner.name}</td>
                <td className="px-3 py-2">
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${BADGE[s.hodApproval] ?? ""}`}
                  >
                    {s.hodApproval}
                  </span>
                </td>
                <td className="px-3 py-2 text-right">
                  <button
                    onClick={() => openPdf(s.id)}
                    className="mr-2 text-xs text-slate-600 underline"
                  >
                    PDF
                  </button>
                  {role === "hod" && s.hodApproval === "submitted" && (
                    <>
                      <button
                        disabled={busy === s.id}
                        onClick={() => decide(s.id, "hod", "approve")}
                        className="mr-2 rounded bg-emerald-600 px-2 py-1 text-xs text-white"
                      >
                        Approve
                      </button>
                      <button
                        disabled={busy === s.id}
                        onClick={() => decide(s.id, "hod", "reject")}
                        className="rounded border border-red-500 px-2 py-1 text-xs text-red-600"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {role === "director" && s.hodApproval === "reviewed" && (
                    <>
                      <button
                        disabled={busy === s.id}
                        onClick={() => decide(s.id, "director", "approve")}
                        className="mr-2 rounded bg-emerald-600 px-2 py-1 text-xs text-white"
                      >
                        Approve
                      </button>
                      <button
                        disabled={busy === s.id}
                        onClick={() => decide(s.id, "director", "reject")}
                        className="rounded border border-red-500 px-2 py-1 text-xs text-red-600"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {sops.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-500">
                  No SOPs yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
