"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiJson } from "@/lib/api";
import { Button, Card, Badge, PageHeader, EmptyState } from "@/components/ui";
import { PlusIcon, KaizenIcon } from "@/components/icons";
import { toast } from "@/lib/toast";

type Kaizen = {
  id: number; ideaTitle: string; descriptionOfIdea: string;
  teamVisibility: string; status: string; createdAt: string;
  owner: { id: number; name: string };
};
const VIS_TONE: Record<string, "neutral" | "brand" | "success"> = {
  private: "neutral", team: "brand", public: "success",
};
const STATUS_TONE: Record<string, "neutral" | "brand" | "success" | "danger" | "warning"> = {
  submitted: "warning",
  hod_approved: "brand",
  hod_rejected: "danger",
  director_approved: "success",
  director_rejected: "danger",
};
const STATUS_LABELS: Record<string, string> = {
  submitted: "Submitted",
  hod_approved: "HOD Approved",
  hod_rejected: "HOD Rejected",
  director_approved: "Approved",
  director_rejected: "Rejected",
};

export default function KaizenPage() {
  const [list, setList] = useState<Kaizen[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiJson<Kaizen[]>("/kaizen").then(setList).catch((e) => toast.error(e.message)).finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kaizen ideas"
        subtitle="Continuous improvement submissions"
        action={<Link href="/kaizen/new"><Button><PlusIcon size={16} /> New idea</Button></Link>}
      />
      {loading ? (
        <Card className="py-6"><EmptyState title="Loading…" /></Card>
      ) : list.length === 0 ? (
        <Card className="py-6"><EmptyState icon={<KaizenIcon size={38} />} title="No kaizen ideas yet" /></Card>
      ) : (
        <div className="space-y-3">
          {list.map((k) => (
            <Link key={k.id} href={`/kaizen/${k.id}`} className="block hover:opacity-90">
            <Card className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="font-display text-[16px] font-medium text-ink">{k.ideaTitle}</h3>
                  <p className="mt-1 line-clamp-2 text-[13px] text-ink-secondary">{k.descriptionOfIdea}</p>
                  <p className="mt-2 text-[12px] text-ink-muted">
                    By {k.owner.name} · {new Date(k.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <Badge tone={STATUS_TONE[k.status] ?? "neutral"}>{STATUS_LABELS[k.status] ?? k.status}</Badge>
                  <Badge tone={VIS_TONE[k.teamVisibility]}>{k.teamVisibility}</Badge>
                </div>
              </div>
            </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
