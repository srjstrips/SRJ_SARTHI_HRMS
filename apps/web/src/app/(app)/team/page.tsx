"use client";
import { useEffect, useMemo, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { CARD, Empty, INPUT, PageTitle } from "@/components/kit";

type Member = { id: number; name: string; designation: string | null; role: string; status: string; company: string | null; subDepartment: string | null; isMe: boolean };
type Team = { department: { id: number; name: string } | null; total: number; hods: number; employees: number; members: Member[] };

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
const ROLE_LABEL: Record<string, string> = { hod: "HOD", sub_hod: "Sub HOD", employee: "Employee", hr: "HR", director: "Director", super_admin: "Admin" };
const STATUS_CLS: Record<string, string> = {
  active: "bg-[#DCFCE7] text-[#166534]",
  pending: "bg-[#FEF3C7] text-[#92400E]",
  inactive: "bg-[#FEE2E2] text-[#991B1B]",
};

export default function TeamPage() {
  const [data, setData] = useState<Team | null>(null);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiJson<Team>("/users/team").then(setData).catch((e) => toast.error((e as Error).message)).finally(() => setLoading(false));
  }, []);

  const query = q.trim().toLowerCase();
  const members = useMemo(
    () => (data?.members ?? []).filter((m) => !query || `${m.name} ${m.designation ?? ""} ${m.subDepartment ?? ""}`.toLowerCase().includes(query)),
    [data, query],
  );

  return (
    <div className="space-y-5">
      <PageTitle title="My team" subtitle={data?.department ? `Everyone in the ${data.department.name} department` : "People in your department"}>
        {data?.department && (
          <div className="flex flex-wrap gap-2.5">
            {[["Total", data.total], ["Heads", data.hods], ["Employees", data.employees]].map(([label, n]) => (
              <div key={label as string} className={`${CARD} flex items-baseline gap-2 px-4 py-2`}>
                <span className="text-[1.25rem] font-semibold leading-tight text-ink">{n}</span>
                <span className="text-sm text-ink-muted">{label}</span>
              </div>
            ))}
          </div>
        )}
      </PageTitle>

      <div>
        <div className="pb-4">
          <input className={`${INPUT} sm:max-w-sm`} placeholder="Search by name, designation or section" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search team" />
        </div>
        {loading ? (
          <div className="p-6 text-base text-ink-muted">Loading…</div>
        ) : !data?.department ? (
          <div className="p-6"><Empty title="No department set" hint="Ask HR to add your department to your profile to see your team." /></div>
        ) : members.length === 0 ? (
          <div className="p-6 text-base text-ink-muted">No one matches “{q}”.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-base">
              <thead className="border-b border-line">
                <tr>
                  {["Name", "Role", "Company", "Department", "Designation", "Status"].map((h) => (
                    <th key={h} className="whitespace-nowrap px-4 py-3 text-left font-medium text-ink-secondary">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-surface">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-light text-sm font-semibold text-ink">{initials(m.name)}</span>
                        <span className="font-medium text-ink">{m.name}</span>
                        {m.isMe && <span className="rounded-full bg-[#F5F5F4] px-2 py-0.5 text-sm font-medium text-ink-secondary">You</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold ${m.role === "hod" || m.role === "sub_hod" ? "bg-[#FFEDD5] text-[#9A3412]" : "bg-[#F5F5F4] text-[#44403C]"}`}>{ROLE_LABEL[m.role] ?? m.role}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-secondary">{m.company ?? "—"}</td>
                    <td className="px-4 py-3 text-ink-secondary">
                      <span className="whitespace-nowrap">{data.department?.name ?? "—"}</span>
                      {m.subDepartment && <span className="ml-2 whitespace-nowrap rounded-md bg-[#F5F5F4] px-1.5 py-0.5 text-sm text-ink-secondary">{m.subDepartment}</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-secondary">{m.designation ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold capitalize ${STATUS_CLS[m.status ?? "active"] ?? STATUS_CLS.active}`}>{m.status ?? "active"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
