"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  DashboardIcon, UsersIcon, TasksIcon, KraIcon, SopIcon, KaizenIcon,
  ChatIcon, NoticeIcon, ComplaintIcon, ChecklistIcon, LeaveIcon,
  ReportIcon, SettingsIcon, LogoutIcon, MenuIcon, BellIcon, SearchIcon, FolderIcon,
} from "./icons";
import { disconnectSocket } from "@/lib/socket";
import { toast } from "@/lib/toast";
import SarthiLogo from "./SarthiLogo";
import { registerWebPush } from "@/lib/firebase";

export type Role = "super_admin" | "director" | "hr" | "hod" | "sub_hod" | "employee" | null;

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; size?: number }>;
  roles?: Role[]; // visible to these roles; omit = everyone
  needs?: "signupApprover"; // also requires this permission from /users/me
};
type NavGroup = { name: string; roles?: Role[]; items: NavItem[] };
export type NavFlags = { signupApprover?: boolean };

const MGMT: Role[] = ["super_admin", "director", "hr", "hod"];
const ADMIN: Role[] = ["super_admin", "director", "hr"];

// Grouped menu. Items are filtered by role, so a worker never sees HR-only pages.
export const NAV_GROUPS: NavGroup[] = [
  {
    name: "Daily",
    items: [
      { href: "/dashboard", label: "Home", icon: DashboardIcon },
      { href: "/leave", label: "Leave", icon: LeaveIcon },
      { href: "/tasks", label: "Tasks", icon: TasksIcon },
      { href: "/chat", label: "Chat", icon: ChatIcon },
      { href: "/notices", label: "Explore", icon: NoticeIcon },
      { href: "/files", label: "My Files", icon: FolderIcon },
      { href: "/team", label: "My team", icon: UsersIcon, roles: ["employee", "sub_hod"] },
      { href: "/account", label: "My account", icon: SettingsIcon },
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
      { href: "/projects", label: "Projects", icon: ReportIcon, roles: ["hod"] },
      { href: "/kra/insights", label: "KRA insights", icon: ReportIcon, roles: ["hod"] },
      { href: "/reports", label: "Reports", icon: ReportIcon, roles: ["hod"] },
    ],
  },
  {
    // Anyone Super admin has made a sign-up approver, whatever their role.
    name: "Approvals",
    items: [
      { href: "/signups/pending", label: "Pending signups", icon: UsersIcon, needs: "signupApprover" },
    ],
  },
  {
    name: "HR admin",
    roles: ADMIN,
    items: [
      { href: "/admin/signup-approvers", label: "Signup approvers", icon: SettingsIcon, roles: ["super_admin"] },
      { href: "/admin/leave-approvers", label: "Leave approvers", icon: SettingsIcon, roles: ["super_admin"] },
      { href: "/employees", label: "Employees", icon: UsersIcon },
      { href: "/reports", label: "Reports", icon: ReportIcon },
      { href: "/training", label: "Training", icon: ReportIcon },
      { href: "/projects", label: "Projects", icon: ReportIcon },
      { href: "/kra/insights", label: "KRA insights", icon: ReportIcon },
      { href: "/kra/director", label: "HOD ratings", icon: KraIcon, roles: ["super_admin", "director"] },
      { href: "/leave/admin", label: "Leave balances", icon: LeaveIcon },
      { href: "/leave/admin/quotas", label: "Leave quotas", icon: LeaveIcon, roles: ["super_admin", "hr"] },
      { href: "/admin/assignments", label: "Assignments", icon: UsersIcon },
      { href: "/admin/chat", label: "Chat admin", icon: ChatIcon },
      { href: "/masters", label: "Masters", icon: SettingsIcon, roles: ["super_admin", "hr"] },
      { href: "/security", label: "Security", icon: SettingsIcon },
    ],
  },
];

const TABS = [
  { href: "/dashboard", label: "Home", icon: DashboardIcon },
  { href: "/leave", label: "Leave", icon: LeaveIcon },
  { href: "/tasks", label: "Tasks", icon: TasksIcon },
  { href: "/more", label: "More", icon: MenuIcon },
];

/**
 * Pages the server only serves to some roles. Opening one by link with another role shows a
 * clear "no access" message instead of a half-empty page. Matches the API's role checks.
 */
const ROUTE_ROLES: [string, Role[]][] = [
  ["/leave/admin", ["super_admin", "director", "hr"]],
  ["/leave/admin/quotas", ["super_admin", "hr"]],
  ["/kra/hod-self", ["super_admin", "hod", "sub_hod"]],
  ["/kra/team", ["super_admin", "hod"]],
  ["/kra/director", ["super_admin", "director"]],
  ["/kra/insights", ["super_admin", "director", "hr", "hod"]],
  ["/employees", ["super_admin", "director", "hr", "hod"]],
  ["/admin/assignments", ["super_admin", "director", "hr", "hod"]],
  ["/admin/chat", ["super_admin", "director", "hr"]],
  ["/security", ["super_admin", "director", "hr"]],
];
function allowedOn(pathname: string, role: Role) {
  if (!role) return true; // role not loaded yet
  const rule = ROUTE_ROLES.find(([p]) => pathname === p || pathname.startsWith(p + "/"));
  return !rule || rule[1].includes(role);
}

export function visibleGroups(role: Role, flags: NavFlags = {}): NavGroup[] {
  const allowed = (i: NavItem) =>
    (!i.roles || (role && i.roles.includes(role))) && (i.needs !== "signupApprover" || !!flags.signupApprover);
  return NAV_GROUPS
    .filter((g) => !g.roles || (role && g.roles.includes(role)))
    .map((g) => ({ ...g, items: g.items.filter(allowed) }))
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
  const [flags, setFlags] = useState<NavFlags>({});
  useEffect(() => {
    setRole(localStorage.getItem("role") as Role);
    setFlags({ signupApprover: localStorage.getItem("canApproveSignups") === "1" });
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
          if (u) {
            const can = !!u.canApproveSignups;
            setFlags({ signupApprover: can });
            localStorage.setItem("canApproveSignups", can ? "1" : "0");
          }
        })
        .catch(() => {});
    }
  }, []);
  const initials = name.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "—";
  return { role, name, designation, initials, flags };
}


export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => { registerWebPush().catch(() => {}); }, []);
  const { role, name, designation, initials, flags } = useMe();
  const [query, setQuery] = useState("");

  const groups = useMemo(() => visibleGroups(role, flags), [role, flags]);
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
    <Link href="/notices" aria-label="Explore" className="relative grid h-[44px] w-[52px] place-items-center rounded-[12px] border-2 border-line bg-white text-ink-secondary hover:bg-surface">
      <BellIcon size={24} />
      {/* TODO(backend): unread notice count badge */}
    </Link>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Sidebar (desktop) */}
      <aside className="hidden w-[272px] shrink-0 flex-col border-r border-line bg-sidebar lg:flex" aria-label="Main menu">
        <div className="border-b border-divider px-7 pb-5 pt-6">
          <SarthiLogo className="h-10 w-auto" priority />
          <div className="mt-2 text-base text-ink-muted">SRJ Steel · HR system</div>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
          {groups.map((g) => (
            <div key={g.name}>
              <div className="px-3.5 pb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">{g.name}</div>
              <ul className="space-y-1">
                {g.items.map((item) => {
                  const active = item.href === activeHref;
                  const Icon = item.icon;
                  return (
                    <li key={g.name + item.href + item.label}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`relative flex min-h-[40px] items-center gap-3 rounded-[10px] px-3 text-[15px] ${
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
          <button type="button" onClick={logout} className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[10px] border border-line text-[15px] font-semibold text-ink-secondary hover:bg-surface">
            <LogoutIcon size={22} /> Log out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (desktop) */}
        <header className="hidden min-h-[84px] shrink-0 flex-wrap items-center gap-4 border-b border-line bg-white px-8 py-3.5 lg:flex">
          <form onSubmit={search} role="search" className="flex h-[44px] max-w-[520px] flex-1 items-center gap-2.5 rounded-[12px] border-2 border-line bg-background px-4 text-ink-muted focus-within:border-brand-600">
            <SearchIcon size={22} />
            <label className="sr-only" htmlFor="shell-search">Search</label>
            <input id="shell-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people, SOPs, tasks…"
              className="min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none placeholder:text-ink-muted" />
          </form>
          <div className="flex-1" />
          {Bell}
          <div className="flex items-center gap-3 pl-2">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-ink-800 text-base font-bold text-white" aria-hidden>{initials}</span>
            <div className="leading-tight">
              <div className="text-base font-bold">{name || "User"}</div>
              <div className="text-sm text-ink-muted">{designation || (role ?? "")}</div>
            </div>
          </div>
        </header>

        {/* Header (phone / tablet) */}
        <header className="flex h-[72px] shrink-0 items-center gap-3 border-b border-line bg-white px-4 lg:hidden">
          {isTabRoot ? (
            <>
              <span className="flex-1"><SarthiLogo className="h-8 w-auto" priority /></span>
              {Bell}
            </>
          ) : (
            <>
              <button type="button" onClick={() => router.back()} aria-label="Go back" className="grid h-12 w-12 place-items-center rounded-[12px] text-ink hover:bg-surface">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
              </button>
              <h1 className="flex-1 truncate text-[1.25rem] font-bold">{pageTitle}</h1>
            </>
          )}
        </header>

        <main className={`flex-1 overflow-y-auto px-4 pt-6 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8 ${hideTabs ? "pb-6" : "pb-28"}`}>
          <div className="w-full">
            {allowedOn(pathname, role) ? children : (
              <div className="mx-auto mt-10 max-w-md rounded-[16px] border border-line bg-white p-8 text-center">
                <p className="text-[1.25rem] font-bold text-ink">You don&apos;t have access to this page</p>
                <p className="mt-2 text-base text-ink-muted">This page is for other roles. If you need it for your work, please ask HR.</p>
                <Link href="/dashboard" className="mt-5 inline-flex min-h-[44px] items-center rounded-[12px] bg-brand px-5 text-base font-bold text-white hover:bg-brand-600">Go to Home</Link>
              </div>
            )}
          </div>
        </main>

        {/* Bottom tab bar (phone / tablet) */}
        {!hideTabs && <nav aria-label="Main tabs" className="fixed inset-x-0 bottom-0 z-30 grid h-[84px] grid-cols-5 border-t border-line bg-white lg:hidden">
          {TABS.map((t) => {
            const active = activeHref === t.href;
            const Icon = t.icon;
            return (
              <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 text-xs font-semibold ${active ? "text-brand-600" : "text-ink-secondary"}`}>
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
