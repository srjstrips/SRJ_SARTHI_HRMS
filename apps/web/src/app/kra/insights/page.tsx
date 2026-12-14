"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

type Scored = {
  user: { id: number; name: string; department?: { name: string } | null } | undefined;
  score: number;
  month: string;
  bucket: "excellent" | "good" | "needs_work";
};

type HodRow = {
  user: { id: number; name: string; department?: { name: string } | null; lastLoginIp: string | null };
  selfPercentage: number | null;
  directorPercentage: number | null;
  month: string | null;
  filled: boolean;
  trend: "up" | "down" | "flat";
  bucket: "excellent" | "good" | "needs_work";
};

const BUCKET_COLOR: Record<string, string> = {
  excellent: "bg-emerald-100 text-emerald-800",
  good: "bg-amber-100 text-amber-800",
  needs_work: "bg-red-100 text-red-800",
};

export default function InsightsPage() {
  const [role, setRole] = useState<string | null>(null);
  const [top, setTop] = useState<Scored[]>([]);
  const [attn, setAttn] = useState<Scored[]>([]);
  const [hods, setHods] = useState<HodRow[]>([]);

  useEffect(() => {
    const r = localStorage.getItem("role");
    setRole(r);
    apiJson<Scored[]>("/kra/insights/top").then(setTop).catch(() => {});
    apiJson<Scored[]>("/kra/insights/attention").then(setAttn).catch(() => {});
    if (r && ["super_admin", "director"].includes(r)) {
      apiJson<HodRow[]>("/kra/insights/hods").then(setHods).catch(() => {});
    }
  }, []);

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <h1 className="text-2xl font-bold">KRA Insights</h1>
      <p className="text-sm text-slate-500">
        Based on the latest rating per person within the last 6 months.
      </p>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <section className="rounded border border-slate-200 p-4">
          <h2 className="font-semibold">Top performers</h2>
          <ul className="mt-2 space-y-2">
            {top.map((t, i) => (
              <li key={i} className="flex items-center justify-between text-sm">
                <span>{t.user?.name ?? `#${i}`}</span>
                <span className={`rounded px-2 py-0.5 text-xs ${BUCKET_COLOR[t.bucket]}`}>
                  {t.score}% · {t.month}
                </span>
              </li>
            ))}
            {top.length === 0 && <li className="text-sm text-slate-500">No data.</li>}
          </ul>
        </section>

        <section className="rounded border border-slate-200 p-4">
          <h2 className="font-semibold">Needs attention</h2>
          <ul className="mt-2 space-y-2">
            {attn.map((t, i) => (
              <li key={i} className="flex items-center justify-between text-sm">
                <span>{t.user?.name ?? `#${i}`}</span>
                <span className={`rounded px-2 py-0.5 text-xs ${BUCKET_COLOR[t.bucket]}`}>
                  {t.score}% · {t.month}
                </span>
              </li>
            ))}
            {attn.length === 0 && <li className="text-sm text-slate-500">No data.</li>}
          </ul>
        </section>
      </div>

      {role && ["super_admin", "director"].includes(role) && (
        <section className="mt-8">
          <h2 className="font-semibold">HOD board</h2>
          <div className="mt-3 overflow-hidden rounded border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-100">
                <tr>
                  <th className="px-3 py-2 text-left">HOD</th>
                  <th className="px-3 py-2 text-left">Department</th>
                  <th className="px-3 py-2 text-right">Self %</th>
                  <th className="px-3 py-2 text-right">Director %</th>
                  <th className="px-3 py-2">Trend</th>
                  <th className="px-3 py-2">Month</th>
                  <th className="px-3 py-2">Last IP</th>
                </tr>
              </thead>
              <tbody>
                {hods.map((h) => (
                  <tr key={h.user.id} className="border-t border-slate-200">
                    <td className="px-3 py-2">{h.user.name}</td>
                    <td className="px-3 py-2">{h.user.department?.name ?? "—"}</td>
                    <td className="px-3 py-2 text-right">{h.selfPercentage ?? "—"}</td>
                    <td className="px-3 py-2 text-right">
                      {h.directorPercentage ?? <span className="text-red-600">pending</span>}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {h.trend === "up" ? "▲" : h.trend === "down" ? "▼" : "—"}
                    </td>
                    <td className="px-3 py-2">{h.month ?? "—"}</td>
                    <td className="px-3 py-2 text-xs text-slate-500">
                      {h.user.lastLoginIp ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
