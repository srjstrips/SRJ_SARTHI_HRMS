"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiJson } from "@/lib/api";

type Kaizen = {
  id: number;
  ideaTitle: string;
  descriptionOfIdea: string;
  teamVisibility: string;
  createdAt: string;
  owner: { id: number; name: string };
};

const VIS_BADGE: Record<string, string> = {
  private: "bg-slate-200 text-slate-700",
  team: "bg-indigo-100 text-indigo-800",
  public: "bg-emerald-100 text-emerald-800",
};

export default function KaizenPage() {
  const [list, setList] = useState<Kaizen[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiJson<Kaizen[]>("/kaizen")
      .then(setList)
      .catch((e) => alert(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Kaizen ideas</h1>
        <Link href="/kaizen/new" className="rounded bg-slate-900 px-4 py-2 text-sm text-white">
          + New idea
        </Link>
      </div>

      {loading ? (
        <p className="mt-6 text-slate-500">Loading…</p>
      ) : list.length === 0 ? (
        <p className="mt-6 text-slate-500">No kaizen ideas yet.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {list.map((k) => (
            <li key={k.id} className="rounded border border-slate-200 p-4">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-semibold">{k.ideaTitle}</h2>
                  <p className="mt-1 text-sm text-slate-600 line-clamp-2">
                    {k.descriptionOfIdea}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    By {k.owner.name} · {new Date(k.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs ${VIS_BADGE[k.teamVisibility] ?? ""}`}>
                  {k.teamVisibility}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
