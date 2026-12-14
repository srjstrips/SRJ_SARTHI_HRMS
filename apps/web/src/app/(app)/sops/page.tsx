"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiJson, authFetch } from "@/lib/api";
import { Button, Card, Table, Thead, Tr, Th, Td, Badge, PageHeader, EmptyState } from "@/components/ui";
import { PlusIcon, SopIcon } from "@/components/icons";

type Sop = {
  id: number; title: string; sopNo: string; sopDepartment: string;
  hodApproval: string;
  owner: { id: number; name: string };
  hod: { id: number; name: string } | null;
  director: { id: number; name: string } | null;
  createdAt: string;
};
const TONE: Record<string, "neutral" | "info" | "warning" | "success" | "danger"> = {
  draft: "neutral", submitted: "info", reviewed: "warning",
  approved: "success", hod_rejected: "danger", director_rejected: "danger",
};

export default function SopsPage() {
  const [sops, setSops] = useState<Sop[]>([]);
  const [role, setRole] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  async function load() { setSops(await apiJson<Sop[]>("/sops")); }
  useEffect(() => { setRole(localStorage.getItem("role")); load().catch((e) => alert(e.message)); }, []);

  async function decide(id: number, kind: "hod" | "director", decision: "approve" | "reject") {
    const remark = decision === "reject" ? prompt("Rejection reason?") ?? "" : undefined;
    setBusy(id);
    try { await apiJson(`/sops/${id}/${kind}-decision`, { method: "POST", body: JSON.stringify({ decision, remark }) }); await load(); }
    catch (e) { alert((e as Error).message); } finally { setBusy(null); }
  }

  async function openPdf(id: number) {
    const res = await authFetch(`/sops/${id}/pdf`);
    const blob = await res.blob();
    window.open(URL.createObjectURL(blob), "_blank");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="SOPs"
        subtitle="Standard Operating Procedures"
        action={<Link href="/sops/new"><Button><PlusIcon size={16} /> New SOP</Button></Link>}
      />

      {sops.length === 0 ? (
        <Card className="py-6"><EmptyState icon={<SopIcon size={38} />} title="No SOPs yet" /></Card>
      ) : (
        <Table>
          <Thead>
            <tr>
              <Th>SOP No</Th><Th>Title</Th><Th>Dept</Th><Th>Owner</Th><Th>Status</Th><Th align="right">Actions</Th>
            </tr>
          </Thead>
          <tbody>
            {sops.map((s) => (
              <Tr key={s.id}>
                <Td className="font-mono text-[12px]">{s.sopNo}</Td>
                <Td>{s.title}</Td>
                <Td>{s.sopDepartment}</Td>
                <Td>{s.owner.name}</Td>
                <Td><Badge tone={TONE[s.hodApproval] ?? "neutral"}>{s.hodApproval}</Badge></Td>
                <Td align="right">
                  <div className="flex justify-end gap-3">
                    <button onClick={() => openPdf(s.id)} className="text-[13px] text-ink-secondary hover:text-ink">PDF</button>
                    {role === "hod" && s.hodApproval === "submitted" && (
                      <>
                        <button disabled={busy === s.id} onClick={() => decide(s.id, "hod", "approve")} className="text-[13px] text-success">Approve</button>
                        <button disabled={busy === s.id} onClick={() => decide(s.id, "hod", "reject")} className="text-[13px] text-danger">Reject</button>
                      </>
                    )}
                    {role === "director" && s.hodApproval === "reviewed" && (
                      <>
                        <button disabled={busy === s.id} onClick={() => decide(s.id, "director", "approve")} className="text-[13px] text-success">Approve</button>
                        <button disabled={busy === s.id} onClick={() => decide(s.id, "director", "reject")} className="text-[13px] text-danger">Reject</button>
                      </>
                    )}
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
