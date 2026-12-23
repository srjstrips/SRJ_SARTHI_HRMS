"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { visibleGroups, useMe, TextSizeControl, confirmLogout, doLogout } from "@/components/AppShell";

// Phone "More" page: profile card, big tiles for everything not in the bottom bar, text size, log out.
const TILE_HREFS = ["/chat", "/notices", "/sops", "/checklists", "/kaizen", "/complaints", "/kra"];
const TAB_HREFS = ["/dashboard", "/attendance", "/leave", "/tasks"];

export default function MorePage() {
  const router = useRouter();
  const { role, name, designation, initials } = useMe();
  const groups = visibleGroups(role);
  const all = groups.flatMap((g) => g.items);
  const seen = new Set<string>();
  const unique = all.filter((i) => (seen.has(i.href) ? false : (seen.add(i.href), true)));
  const main = TILE_HREFS.map((h) => unique.find((i) => i.href === h)).filter(Boolean) as typeof all;
  const extra = unique.filter((i) => !TILE_HREFS.includes(i.href) && !TAB_HREFS.includes(i.href));

  const tile = "flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-[16px] border border-line bg-white p-4 text-center text-[1.125rem] font-bold text-ink hover:bg-surface";

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 rounded-[16px] border border-line bg-white p-5">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-ink-800 text-[1.5rem] font-bold text-white" aria-hidden>{initials}</span>
        <div className="min-w-0">
          <div className="truncate text-[1.375rem] font-bold">{name || "User"}</div>
          <div className="truncate text-[1.0625rem] text-ink-muted">{designation || role || ""}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {main.map((i) => (
          <Link key={i.href} href={i.href} className={tile}>
            <span className="grid h-12 w-12 place-items-center rounded-[12px] bg-[#FFEDD5] text-brand-600"><i.icon size={26} /></span>
            {i.label}
          </Link>
        ))}
      </div>

      {extra.length > 0 && (
        <section aria-label="More pages">
          <h2 className="mb-3 text-[1.25rem] font-bold">More pages</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {extra.map((i) => (
              <Link key={i.href} href={i.href} className={tile}>
                <span className="grid h-12 w-12 place-items-center rounded-[12px] bg-[#FFEDD5] text-brand-600"><i.icon size={26} /></span>
                {i.label}
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="flex items-center justify-between gap-4 rounded-[16px] border border-line bg-white p-5">
        <span className="text-[1.125rem] font-bold">Text size</span>
        <TextSizeControl />
      </div>

      <button type="button" onClick={() => { if (confirmLogout()) doLogout(router); }}
        className="flex min-h-[56px] w-full items-center justify-center rounded-[12px] border-2 border-[#FCA5A5] bg-white text-[1.1875rem] font-bold text-[#991B1B] hover:bg-[#FEE2E2]">
        Log out
      </button>
    </div>
  );
}
