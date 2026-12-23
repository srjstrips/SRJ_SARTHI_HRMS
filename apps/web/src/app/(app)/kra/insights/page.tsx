"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { Card, CardHeader, Table, Thead, Tr, Th, Td, Badge, PageHeader } from "@/components/ui";
import { toast } from "@/lib/toast";

type Scored = {
  user: { id: number; name: string; department?: { name: string } | null } | undefined;
  score: number; month: string;
  bucket: "excellent" | "good" | "needs_work";
};
type HodRow = {
  user: { id: number; name: string; department?: { name: string } | null; lastLoginIp: string | null };
  selfPercentage: number | null; directorPercentage: number | null;
  month: string | null; filled: boolean;
  trend: "up" | "down" | "flat";
  bucket: "excellent" | "good" | "needs_work";
};
const TONE: Record<string, "success" | "warning" | "danger"> = {
  excellent: "success", good: "warning", needs_work: "danger",
};

export default function InsightsPage() {
  const [role, setRole] = useState<string | null>(null);
  const [top, setTop] = useState<Scored[]>([]);
  const [attn, setAttn] = useState<Scored[]>([]);
  const [hods, setHods] = useState<HodRow[]>([]);

  useEffect(() => {
    const r = localStorage.getItem("role");
    setRole(r);
    apiJson<Scored[]>("/kra/insights/top").then(setTop).catch((e) => toast.error(e.message));
    apiJson<Scored[]>("/kra/insights/attention").then(setAttn).catch((e) => toast.error(e.message));
    if (r && ["super_admin", "director"].includes(r)) {
      apiJson<HodRow[]>("/kra/insights/hods").then(setHods).catch((e) => toast.error(e.message));
    }
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader title="KRA Insights" subtitle="Latest rating per person within the last 6 months" />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title="Top performers" />
          <ul className="divide-y divide-divider">
            {top.length === 0 && <li className="px-5 py-4 text-[1.125rem] text-ink-muted">No data.</li>}
            {top.map((t, i) => (
              <li key={i} className="flex items-center justify-between px-5 py-3 text-[1.125rem]">
                <span className="text-ink">{t.user?.name ?? `#${i}`}</span>
                <Badge tone={TONE[t.bucket]}>{t.score}% · {t.month}</Badge>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Needs attention" />
          <ul className="divide-y divide-divider">
            {attn.length === 0 && <li className="px-5 py-4 text-[1.125rem] text-ink-muted">No data.</li>}
            {attn.map((t, i) => (
              <li key={i} className="flex items-center justify-between px-5 py-3 text-[1.125rem]">
                <span className="text-ink">{t.user?.name ?? `#${i}`}</span>
                <Badge tone={TONE[t.bucket]}>{t.score}% · {t.month}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {role && ["super_admin", "director"].includes(role) && (
        <div>
          <h2 className="mb-3 font-display text-[1.125rem] font-medium">HOD board</h2>
          <Table>
            <Thead>
              <tr>
                <Th>HOD</Th><Th>Department</Th><Th align="right">Self %</Th><Th align="right">Director %</Th>
                <Th align="center">Trend</Th><Th>Month</Th><Th>Last IP</Th>
              </tr>
            </Thead>
            <tbody>
              {hods.map((h) => (
                <Tr key={h.user.id}>
                  <Td>{h.user.name}</Td>
                  <Td>{h.user.department?.name ?? "—"}</Td>
                  <Td align="right">{h.selfPercentage ?? "—"}</Td>
                  <Td align="right">{h.directorPercentage ?? <span className="text-danger">pending</span>}</Td>
                  <Td align="center">{h.trend === "up" ? "▲" : h.trend === "down" ? "▼" : "—"}</Td>
                  <Td>{h.month ?? "—"}</Td>
                  <Td className="text-[1.125rem] text-ink-muted">{h.user.lastLoginIp ?? "—"}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </div>
  );
}
