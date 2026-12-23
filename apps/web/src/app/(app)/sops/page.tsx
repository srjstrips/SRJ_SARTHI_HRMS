"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiJson, authFetch } from "@/lib/api";
import { CARD, BTN_PRIMARY, BTN_OUTLINE, Chip, PageTitle, Empty, INPUT, type Tone } from "@/components/kit";
import { toast } from "@/lib/toast";

type Sop = {
  id: number; title: string; sopNo: string; sopDepartment: string;
  hodApproval: string;
  owner: { id: number; name: string };
  hod: { id: number; name: string } | null;
  director: { id: number; name: string } | null;
  createdAt: string;
};

const TONE: Record<string, Tone> = {
  draft: "neutral", submitted: "info", reviewed: "warning",
  approved: "success", hod_rejected: "danger", director_rejected: "danger",
};
const LABEL: Record<string, string> = {
  draft: "Draft", submitted: "Waiting for HOD", reviewed: "Waiting for director",
  approved: "Approved", hod_rejected: "Rejected by HOD", director_rejected: "Rejected by director",
};

// Display only: "5) Motor check" -> "Motor check". Stored title is not changed.
const cleanTitle = (t: string) => t.replace(/^\s*\d+\s*[).]\s*/, "").trim();
const normTitle = (t: string) => cleanTitle(t).toLowerCase().replace(/\s+/g, " ");
const dateOf = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default function SopsPage() {
  const [sops, setSops] = useState<Sop[] | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("All");
  const [showDupes, setShowDupes] = useState(false);

  async function load() { setSops(await apiJson<Sop[]>("/sops")); }
  useEffect(() => { setRole(localStorage.getItem("role")); load().catch((e) => { toast.error(e.message); setSops([]); }); }, []);

  async function decide(id: number, kind: "hod" | "director", decision: "approve" | "reject") {
    const remark = decision === "reject" ? prompt("Why are you rejecting this SOP?") ?? "" : undefined;
    setBusy(id);
    try { await apiJson(`/sops/${id}/${kind}-decision`, { method: "POST", body: JSON.stringify({ decision, remark }) }); await load(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }

  async function openPdf(id: number) {
    try {
      const res = await authFetch(`/sops/${id}/pdf`);
      const blob = await res.blob();
      window.open(URL.createObjectURL(blob), "_blank");
    } catch (e) { toast.error((e as Error).message); }
  }

  const list = sops ?? [];
  const depts = useMemo(() => Array.from(new Set(list.map((s) => s.sopDepartment).filter(Boolean))).sort(), [list]);

  // Titles that appear more than once (same text after removing the number).
  const dupeTitles = useMemo(() => {
    const count = new Map<string, number>();
    list.forEach((s) => count.set(normTitle(s.title), (count.get(normTitle(s.title)) ?? 0) + 1));
    return new Set(Array.from(count).filter(([, n]) => n > 1).map(([k]) => k));
  }, [list]);

  const waiting = (s: Sop) => s.hodApproval === "submitted" || s.hodApproval === "reviewed";
  const shown = list.filter((s) => {
    if (showDupes && !dupeTitles.has(normTitle(s.title))) return false;
    if (dept === "Waiting sign-off") { if (!waiting(s)) return false; }
    else if (dept !== "All" && s.sopDepartment !== dept) return false;
    const needle = q.trim().toLowerCase();
    return !needle || `${s.title} ${s.sopNo} ${s.owner.name}`.toLowerCase().includes(needle);
  });

  const canDecide = (s: Sop) =>
    (role === "hod" && s.hodApproval === "submitted") || (role === "director" && s.hodApproval === "reviewed");
  const decider = (s: Sop): "hod" | "director" => (s.hodApproval === "submitted" ? "hod" : "director");

  const pill = (active: boolean) =>
    `inline-flex min-h-[48px] items-center rounded-full border-2 px-5 text-[1.0625rem] font-bold transition-colors ${active ? "border-brand bg-brand text-white" : "border-line bg-white text-ink hover:bg-brand-light"}`;

  const Actions = ({ s }: { s: Sop }) => canDecide(s) ? (
    <div className="flex flex-wrap gap-2">
      <button disabled={busy === s.id} onClick={() => decide(s.id, decider(s), "approve")} className="min-h-[48px] rounded-[12px] bg-success px-4 text-[1.0625rem] font-bold text-white disabled:opacity-50">Approve</button>
      <button disabled={busy === s.id} onClick={() => decide(s.id, decider(s), "reject")} className="min-h-[48px] rounded-[12px] border-2 border-[#FCA5A5] bg-white px-4 text-[1.0625rem] font-bold text-[#991B1B] disabled:opacity-50">Reject</button>
    </div>
  ) : null;

  return (
    <div className="space-y-5">
      <PageTitle title="SOPs" subtitle="Step-by-step work instructions for every machine.">
        <Link href="/sops/new" className={BTN_PRIMARY}>+ Add SOP</Link>
      </PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search" value={q} onChange={(e) => setQ(e.target.value)}
          aria-label="Search SOPs" placeholder="Search: motor, transformer, panel…"
          className={`${INPUT} sm:max-w-md`}
        />
        <div className="flex flex-wrap gap-2">
          {["All", ...depts, "Waiting sign-off"].map((d) => (
            <button key={d} onClick={() => setDept(d)} aria-pressed={dept === d} className={pill(dept === d)}>{d}</button>
          ))}
        </div>
      </div>

      {dupeTitles.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-[12px] border-2 border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-[#92400E]">
          <span className="min-w-0 flex-1 text-[1.0625rem]">
            <b>{dupeTitles.size} {dupeTitles.size === 1 ? "SOP title looks" : "SOP titles look"} like duplicates.</b> Same title appears more than once.
          </span>
          <button onClick={() => setShowDupes((v) => !v)} className="min-h-[48px] rounded-[12px] border-2 border-[#92400E] bg-white px-4 text-[1.0625rem] font-bold">
            {showDupes ? "Show all" : "Review duplicates"}
          </button>
        </div>
      )}

      {sops === null ? (
        <div className={`${CARD} p-6`}><Empty title="Loading SOPs…" /></div>
      ) : shown.length === 0 ? (
        <div className={`${CARD} p-6`}>
          <Empty title={list.length === 0 ? "No SOPs yet" : "No SOP matches your search"} hint={list.length === 0 ? "Press “Add SOP” to write the first one." : "Try a shorter word or press All."} />
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <section className={`${CARD} hidden overflow-hidden md:block`}>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line bg-[#F5F5F4] text-[1.0625rem]">
                  <th scope="col" className="px-5 py-3 font-bold">SOP no.</th>
                  <th scope="col" className="px-5 py-3 font-bold">Title</th>
                  <th scope="col" className="px-5 py-3 font-bold">Dept</th>
                  <th scope="col" className="px-5 py-3 font-bold">Status</th>
                  <th scope="col" className="px-5 py-3 font-bold">Open</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-0 align-top">
                    <td className="whitespace-nowrap px-5 py-4 text-[1.0625rem] font-bold">{s.sopNo || "—"}</td>
                    <th scope="row" className="px-5 py-4 text-[1.1875rem] font-bold">
                      <Link href={`/sops/${s.id}`} className="hover:text-brand-600">{cleanTitle(s.title)}</Link>
                      <div className="mt-1 text-[1rem] font-normal text-ink-muted">
                        {s.owner.name} · {dateOf(s.createdAt)}
                        {dupeTitles.has(normTitle(s.title)) && <span className="ml-2 font-bold text-[#92400E]">same title as another SOP</span>}
                      </div>
                    </th>
                    <td className="whitespace-nowrap px-5 py-4 text-[1.0625rem]">{s.sopDepartment || "—"}</td>
                    <td className="px-5 py-4"><Chip tone={TONE[s.hodApproval] ?? "neutral"}>{LABEL[s.hodApproval] ?? s.hodApproval}</Chip></td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <button onClick={() => openPdf(s.id)} className={`${BTN_OUTLINE} !min-h-[48px]`}>Open PDF</button>
                        <Actions s={s} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Phone cards */}
          <ul className="space-y-3 md:hidden">
            {shown.map((s) => (
              <li key={s.id} className={`${CARD} p-4`}>
                <Link href={`/sops/${s.id}`} className="flex items-center gap-3">
                  <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-brand-light text-brand-600">
                    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5" /></svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[1.1875rem] font-bold leading-snug">{cleanTitle(s.title)}</span>
                    <span className="mt-0.5 block text-[1rem] text-ink-muted">{s.sopNo || "—"} · {LABEL[s.hodApproval] ?? s.hodApproval}</span>
                  </span>
                  <span aria-hidden className="text-[1.75rem] text-ink-muted">›</span>
                </Link>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button onClick={() => openPdf(s.id)} className={`${BTN_OUTLINE} !min-h-[48px]`}>Open PDF</button>
                  <Actions s={s} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {/* TODO(backend): duplicate check is title-only on the client. A real "modified copy" link needs an API field. */}
    </div>
  );
}
