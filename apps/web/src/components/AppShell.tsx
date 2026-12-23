"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  DashboardIcon, UsersIcon, TasksIcon, KraIcon, SopIcon, KaizenIcon,
  ChatIcon, NoticeIcon, ComplaintIcon, ChecklistIcon, LeaveIcon,
  ReportIcon, SettingsIcon, LogoutIcon, MenuIcon, BellIcon, SearchIcon, ClockIcon,
} from "./icons";
import { disconnectSocket } from "@/lib/socket";
import { toast } from "@/lib/toast";
import { TEXT_SCALES, getTextScale, setTextScale, type TextScale } from "@/lib/session";

export type Role = "super_admin" | "director" | "hr" | "hod" | "sub_hod" | "employee" | null;

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; size?: number }>;
  roles?: Role[]; // visible to these roles; omit = everyone
};
type NavGroup = { name: string; roles?: Role[]; items: NavItem[] };

const MGMT: Role[] = ["super_admin", "director", "hr", "hod"];
const ADMIN: Role[] = ["super_admin", "director", "hr"];

// Grouped menu. Items are filtered by role, so a worker never sees HR-only pages.
export const NAV_GROUPS: NavGroup[] = [
  {
    name: "Daily",
    items: [
      { href: "/dashboard", label: "Home", icon: DashboardIcon },
      { href: "/attendance", label: "Attendance", icon: ClockIcon },
      { href: "/leave", label: "Leave", icon: LeaveIcon },
      { href: "/tasks", label: "Tasks", icon: TasksIcon },
      { href: "/chat", label: "Chat", icon: ChatIcon },
      { href: "/notices", label: "Notices", icon: NoticeIcon },
    ],
  },
  {
    name: "Plant work",
    items: [
      { href: "/sops", label: "SOPs", icon: SopIcon },
      { href: "/checklists", label: "Checklists", icon: ChecklistIcon },
      { href: "/kaizen", label: "Kaizen ideas", icon: KaizenIcon },
      { href: "/complaints", label: "Complaints", icon: ComplaintIcon },
    ],
  },
  {
    name: "Performance",
    items: [
      { href: "/kra", label: "My KRA", icon: KraIcon },
      { href: "/kra/hod-self", label: "My HOD KRA", icon: KraIcon, roles: ["hod", "sub_hod"] },
    ],
  },
  {
    name: "My team",
    roles: ["hod", "sub_hod"],
    items: [
      { href: "/leave", label: "Approvals", icon: LeaveIcon },
      { href: "/employees", label: "Team members", icon: UsersIcon },
      { href: "/signups/pending", label: "Pending signups", icon: UsersIcon, roles: ["hod"] },
      { href: "/projects", label: "Projects", icon: ReportIcon, roles: ["hod"] },
      { href: "/kra/insights", label: "KRA insights", icon: ReportIcon, roles: ["hod"] },
      { href: "/reports", label: "Reports", icon: ReportIcon, roles: ["hod"] },
    ],
  },
  {
    name: "HR admin",
    roles: ADMIN,
    items: [
      { href: "/signups/pending", label: "Pending signups", icon: UsersIcon },
      { href: "/employees", label: "Employees", icon: UsersIcon },
      { href: "/reports", label: "Reports", icon: ReportIcon },
      { href: "/training", label: "Training", icon: ReportIcon },
      { href: "/projects", label: "Projects", icon: ReportIcon },
      { href: "/kra/insights", label: "KRA insights", icon: ReportIcon },
      { href: "/kra/director", label: "HOD ratings", icon: KraIcon, roles: ["super_admin", "director"] },
      { href: "/leave/admin", label: "Leave balances", icon: LeaveIcon },
      { href: "/admin/assignments", label: "Assignments", icon: UsersIcon },
      { href: "/admin/chat", label: "Chat admin", icon: ChatIcon },
      { href: "/masters", label: "Masters", icon: SettingsIcon, roles: ["super_admin", "hr"] },
      { href: "/security", label: "Security", icon: SettingsIcon },
    ],
  },
];

const TABS = [
  { href: "/dashboard", label: "Home", icon: DashboardIcon },
  { href: "/attendance", label: "Attendance", icon: ClockIcon },
  { href: "/leave", label: "Leave", icon: LeaveIcon },
  { href: "/tasks", label: "Tasks", icon: TasksIcon },
  { href: "/more", label: "More", icon: MenuIcon },
];

export function visibleGroups(role: Role): NavGroup[] {
  return NAV_GROUPS
    .filter((g) => !g.roles || (role && g.roles.includes(role)))
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.roles || (role && i.roles.includes(role))) }))
    .filter((g) => g.items.length > 0);
}

export function confirmLogout(): boolean {
  return window.confirm("Are you sure you want to log out?");
}

export function doLogout(router: ReturnType<typeof useRouter>) {
  const token = localStorage.getItem("accessToken");
  if (token) {
    // Best effort: end the session on the server too.
    fetch("/api/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  }
  disconnectSocket();
  const keep = localStorage.getItem("textScale");
  localStorage.clear();
  if (keep) localStorage.setItem("textScale", keep);
  router.replace("/login");
}

export function useMe() {
  const [role, setRole] = useState<Role>(null);
  const [name, setName] = useState("");
  const [designation, setDesignation] = useState("");
  useEffect(() => {
    setRole(localStorage.getItem("role") as Role);
    const cached = localStorage.getItem("userName");
    if (cached) setName(cached);
    const token = localStorage.getItem("accessToken");
    if (token) {
      fetch("/api/users/me", { headers: { Authorization: `Bearer ${token}` } })
        .then((res) => (res.ok ? res.json() : null))
        .then((u) => {
          if (u?.role) { setRole(u.role as Role); localStorage.setItem("role", u.role); } // server is the source of truth
          if (u?.name) { setName(u.name); localStorage.setItem("userName", u.name); }
          if (u?.designation) setDesignation(u.designation);
        })
        .catch(() => {});
    }
  }, []);
  const initials = name.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "—";
  return { role, name, designation, initials };
}

export function TextSizeControl({ className = "" }: { className?: string }) {
  const [scale, setScale] = useState<TextScale>(100);
  useEffect(() => { setScale(getTextScale()); }, []);
  function apply(n: TextScale) { setScale(n); setTextScale(n); }
  const idx = TEXT_SCALES.indexOf(scale);
  const btn = "h-[48px] w-[52px] font-bold text-ink-secondary hover:bg-surface focus-visible:z-10";
  return (
    <div role="group" aria-label="Text size" className={`flex items-center overflow-hidden rounded-[12px] border-2 border-line bg-white ${className}`}>
      <button type="button" aria-label="Smaller text" disabled={idx === 0} onClick={() => apply(TEXT_SCALES[idx - 1])} className={`${btn} text-[1.0625rem] disabled:opacity-40`}>A−</button>
      <button type="button" aria-label="Normal text" onClick={() => apply(100)} aria-pressed={scale === 100}
        className={`${btn} border-x-2 border-line text-[1.25rem] ${scale === 100 ? "bg-brand-light text-brand-600" : ""}`}>A</button>
      <button type="button" aria-label="Bigger text" disabled={idx === TEXT_SCALES.length - 1} onClick={() => apply(TEXT_SCALES[idx + 1])} className={`${btn} text-[1.4375rem] disabled:opacity-40`}>A+</button>
    </div>
  );
}

function Logo({ size = 40 }: { size?: number }) {
  return (
    <span style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-[12px] bg-brand text-[1.375rem] font-bold text-white" aria-hidden>S</span>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { role, name, designation, initials } = useMe();
  const [query, setQuery] = useState("");

  const groups = useMemo(() => visibleGroups(role), [role]);
  const allItems = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  // The most specific matching item is the active one (so /kra/hod-self does not also light up /kra).
  const activeHref = useMemo(() => {
    const hits = [...allItems, ...TABS].filter((i) => pathname === i.href || pathname.startsWith(i.href + "/"));
    return hits.sort((a, b) => b.href.length - a.href.length)[0]?.href ?? "";
  }, [allItems, pathname]);

  const isTabRoot = TABS.some((t) => t.href === pathname);
  // The chat screen is full-screen on phones (like a messaging app): no bottom tabs, the header back arrow leaves it.
  const hideTabs = pathname.startsWith("/chat");
  const pageTitle = allItems.find((i) => i.href === activeHref)?.label ?? (pathname === "/more" ? "More" : "Back");

  function logout() { if (confirmLogout()) doLogout(router); }

  // TODO(backend): search people, SOPs and tasks. For now it jumps to a matching menu page.
  function search(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    const hit = allItems.find((i) => i.label.toLowerCase().includes(q));
    if (hit) { router.push(hit.href); setQuery(""); } else toast.error(`No page called "${query.trim()}"`);
  }

  const Bell = (
    <Link href="/notices" aria-label="Notices" className="relative grid h-[52px] w-[52px] place-items-center rounded-[12px] border-2 border-line bg-white text-ink-secondary hover:bg-surface">
      <BellIcon size={24} />
      {/* TODO(backend): unread notice count badge */}
    </Link>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Sidebar (desktop) */}
      <aside className="hidden w-[272px] shrink-0 flex-col border-r border-line bg-sidebar lg:flex" aria-label="Main menu">
        <div className="border-b border-divider px-7 pb-5 pt-6">
          <div className="flex items-center gap-2.5">
            <Logo />
            <span className="text-[1.625rem] font-bold tracking-wide text-ink">SARTHI</span>
          </div>
          <div className="mt-2 text-[0.9375rem] text-ink-muted">SRJ Steel · HR system</div>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
          {groups.map((g) => (
            <div key={g.name}>
              <div className="px-3.5 pb-1.5 text-[0.9375rem] font-bold uppercase tracking-wider text-ink-muted">{g.name}</div>
              <ul className="space-y-1">
                {g.items.map((item) => {
                  const active = item.href === activeHref;
                  const Icon = item.icon;
                  return (
                    <li key={g.name + item.href + item.label}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`relative flex min-h-[50px] items-center gap-3.5 rounded-[12px] px-3.5 text-[1.125rem] ${
                          active ? "bg-brand-light font-bold text-brand-600" : "text-ink-secondary hover:bg-surface"
                        }`}
                      >
                        {active && <span className="absolute inset-y-2 left-0 w-1 rounded-r bg-brand" aria-hidden />}
                        <Icon size={24} />
                        <span className="flex-1">{item.label}</span>
                        {/* TODO(backend): count badges for Tasks, Chat and Approvals */}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-divider p-4">
          <button type="button" onClick={logout} className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-[12px] border-2 border-line text-[1.125rem] font-bold text-ink-secondary hover:bg-surface">
            <LogoutIcon size={22} /> Log out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (desktop) */}
        <header className="hidden min-h-[84px] shrink-0 flex-wrap items-center gap-4 border-b border-line bg-white px-10 py-3.5 lg:flex">
          <form onSubmit={search} role="search" className="flex h-[52px] max-w-[520px] flex-1 items-center gap-2.5 rounded-[12px] border-2 border-line bg-background px-4 text-ink-muted focus-within:border-brand-600">
            <SearchIcon size={22} />
            <label className="sr-only" htmlFor="shell-search">Search</label>
            <input id="shell-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people, SOPs, tasks…"
              className="min-w-0 flex-1 border-0 bg-transparent text-[1.125rem] text-ink outline-none placeholder:text-ink-muted" />
          </form>
          <div className="flex-1" />
          <TextSizeControl />
          {Bell}
          <div className="flex items-center gap-3 pl-2">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-ink-800 text-[1.125rem] font-bold text-white" aria-hidden>{initials}</span>
            <div className="leading-tight">
              <div className="text-[1.125rem] font-bold">{name || "User"}</div>
              <div className="text-[0.9375rem] text-ink-muted">{designation || (role ?? "")}</div>
            </div>
          </div>
        </header>

        {/* Header (phone / tablet) */}
        <header className="flex h-[72px] shrink-0 items-center gap-3 border-b border-line bg-white px-4 lg:hidden">
          {isTabRoot ? (
            <>
              <Logo size={40} />
              <span className="flex-1 text-[1.375rem] font-bold tracking-wide">SARTHI</span>
              {Bell}
            </>
          ) : (
            <>
              <button type="button" onClick={() => router.back()} aria-label="Go back" className="grid h-12 w-12 place-items-center rounded-[12px] text-ink hover:bg-surface">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
              </button>
              <h1 className="flex-1 truncate text-[1.375rem] font-bold">{pageTitle}</h1>
            </>
          )}
        </header>

        <main className={`flex-1 overflow-y-auto px-4 pt-6 sm:px-6 lg:px-10 lg:pb-10 lg:pt-8 ${hideTabs ? "pb-6" : "pb-28"}`}>
          <div className="mx-auto w-full max-w-[1160px]">{children}</div>
        </main>

        {/* Bottom tab bar (phone / tablet) */}
        {!hideTabs && <nav aria-label="Main tabs" className="fixed inset-x-0 bottom-0 z-30 grid h-[84px] grid-cols-5 border-t border-line bg-white lg:hidden">
          {TABS.map((t) => {
            const active = activeHref === t.href;
            const Icon = t.icon;
            return (
              <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 text-[0.875rem] font-bold ${active ? "text-brand-600" : "text-ink-secondary"}`}>
                <span className={`grid h-9 w-14 place-items-center rounded-full ${active ? "bg-[#FFEDD5]" : ""}`}><Icon size={26} /></span>
                {t.label}
              </Link>
            );
          })}
        </nav>}
      </div>
    </div>
  );
}
