"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiJson } from "@/lib/api";
import { CARD, BTN_PRIMARY, Chip, PageTitle, Empty, type Tone } from "@/components/kit";
import { toast } from "@/lib/toast";

type Kaizen = {
  id: number; ideaTitle: string; descriptionOfIdea: string;
  teamVisibility: string; status: string; createdAt: string;
  owner: { id: number; name: string };
};
const VIS_TONE: Record<string, "neutral" | "brand" | "success"> = {
  private: "neutral", team: "brand", public: "success",
};
const STATUS_TONE: Record<string, Tone> = {
  submitted: "warning",
  hod_approved: "brand",
  hod_rejected: "danger",
  director_approved: "success",
  director_rejected: "danger",
};
const STATUS_LABELS: Record<string, string> = {
  submitted: "HOD is checking",
  hod_approved: "HOD approved",
  hod_rejected: "HOD said no",
  director_approved: "Approved",
  director_rejected: "Not approved",
};

export default function KaizenPage() {
  const [list, setList] = useState<Kaizen[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiJson<Kaizen[]>("/kaizen").then(setList).catch((e) => toast.error(e.message)).finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageTitle title="Kaizen ideas" subtitle="Small ideas that make work safer, faster or cheaper. Every idea counts.">
        <Link href="/kaizen/new" className={BTN_PRIMARY}>+ Share a new idea</Link>
      </PageTitle>
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <section className="space-y-3">
          <h2 className="text-[1.5rem] font-bold">My ideas</h2>
          {loading ? (
            <div className={`${CARD} p-6`}><Empty title="Loading…" /></div>
          ) : list.length === 0 ? (
            <div className={`${CARD} p-6`}><Empty title="No ideas yet" hint="Press “Share a new idea” to send your first one." /></div>
          ) : list.map((k) => (
            <Link key={k.id} href={`/kaizen/${k.id}`} className={`${CARD} block p-5 hover:bg-[#F5F5F4]`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <b className="min-w-0 flex-1 text-[1.125rem]">{k.ideaTitle}</b>
                <Chip tone={STATUS_TONE[k.status] ?? "neutral"}>{STATUS_LABELS[k.status] ?? k.status}</Chip>
              </div>
              <p className="mt-1.5 line-clamp-2 text-[1.125rem] text-ink-secondary">{k.descriptionOfIdea}</p>
              <p className="mt-2 text-[1.125rem] text-ink-muted">By {k.owner.name} · Sent on {new Date(k.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
            </Link>
          ))}
        </section>
        <aside className={`${CARD} h-fit p-5`}>
          <b className="text-[1.125rem]">How it works</b>
          <ol className="mt-3 list-decimal space-y-2 pl-6 text-[1.125rem]">
            <li>You send the idea</li>
            <li>Your HOD checks it</li>
            <li>The best ideas are shown to everyone</li>
          </ol>
        </aside>
      </div>
    </div>
  );
}
