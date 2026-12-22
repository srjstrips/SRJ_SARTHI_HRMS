"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  DashboardIcon, UsersIcon, TasksIcon, KraIcon, SopIcon, KaizenIcon,
  ChatIcon, NoticeIcon, ComplaintIcon, ChecklistIcon, LeaveIcon,
  ReportIcon, SettingsIcon, LogoutIcon, MenuIcon, BellIcon,
} from "./icons";
import { disconnectSocket } from "@/lib/socket";


type Role = "super_admin" | "director" | "hr" | "hod" | "sub_hod" | "employee" | null;

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; size?: number }>;
  roles?: Role[]; // visible to these roles; omit = all
};

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: DashboardIcon },
  { href: "/tasks", label: "Tasks", icon: TasksIcon },
  { href: "/attendance", label: "Attendance", icon: ChecklistIcon },
  { href: "/leave", label: "Leave", icon: LeaveIcon },
  { href: "/notices", label: "Announcements", icon: NoticeIcon },
  { href: "/chat", label: "Chat", icon: ChatIcon },
  { href: "/kra", label: "KRA & Ratings", icon: KraIcon },
  { href: "/kaizen", label: "Kaizen", icon: KaizenIcon },
  { href: "/sops", label: "SOPs", icon: SopIcon },
  { href: "/checklists", label: "Checklists", icon: ChecklistIcon },
  { href: "/complaints", label: "Complaints", icon: ComplaintIcon },
  { href: "/projects", label: "Projects", icon: ReportIcon, roles: ["super_admin", "director", "hr", "hod"] },
  { href: "/employees", label: "Employees", icon: UsersIcon, roles: ["super_admin", "director", "hr", "hod"] },
  { href: "/kra/hod-self", label: "My HOD KRA", icon: KraIcon, roles: ["hod", "sub_hod"] },
  { href: "/kra/insights", label: "KRA Insights", icon: ReportIcon, roles: ["super_admin", "director", "hr", "hod"] },
  { href: "/kra/director", label: "HOD Ratings", icon: KraIcon, roles: ["super_admin", "director"] },
  { href: "/reports", label: "Reports", icon: ReportIcon, roles: ["super_admin", "director", "hr", "hod"] },
  { href: "/training", label: "Training", icon: ReportIcon, roles: ["super_admin", "director", "hr"] },
  { href: "/masters", label: "Masters", icon: SettingsIcon, roles: ["super_admin", "hr"] },
  { href: "/admin/assignments", label: "Assignments", icon: UsersIcon, roles: ["super_admin", "director", "hr"] },
  { href: "/admin/chat", label: "Chat Admin", icon: ChatIcon, roles: ["super_admin", "director", "hr"] },
  { href: "/leave/admin", label: "Leave Balances", icon: LeaveIcon, roles: ["super_admin", "director", "hr"] },
  { href: "/security", label: "Security", icon: SettingsIcon, roles: ["super_admin", "director", "hr"] },
  { href: "/signups/pending", label: "Pending Signups", icon: UsersIcon, roles: ["super_admin", "director", "hr", "hod"] },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [role, setRole] = useState<Role>(null);
  const [name, setName] = useState<string>("");
  const [designation, setDesignation] = useState<string>("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const r = (typeof window !== "undefined" ? localStorage.getItem("role") : null) as Role;
    setRole(r);
    // user name is cached by login; fallback to /users/me
    const cached = typeof window !== "undefined" ? localStorage.getItem("userName") : null;
    if (cached) setName(cached);
    const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
    if (token) {
      fetch("/api/users/me", { headers: { Authorization: `Bearer ${token}` } })
        .then((res) => (res.ok ? res.json() : null))
        .then((u) => {
          // Keep role in sync with the server (localStorage can be stale).
          if (u?.role) {
            setRole(u.role as Role);
            localStorage.setItem("role", u.role);
          }
          if (u?.name) {
            setName(u.name);
            localStorage.setItem("userName", u.name);
          }
          if (u?.designation) setDesignation(u.designation);
        })
        .catch(() => {});
    }
  }, []);

  function logout() {
    const token = localStorage.getItem("accessToken");
    if (token) {
      // Best effort: end the session on the server too.
      fetch("/api/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    }
    disconnectSocket();
    localStorage.clear();
    router.replace("/login");
  }

  const items = NAV.filter((n) => !n.roles || (role && n.roles.includes(role)));
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "—";

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[260px] shrink-0 border-r border-line bg-sidebar shadow-[1px_0_0_rgba(16,24,40,0.03)] transition-transform md:static md:translate-x-0 md:h-screen ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className="border-b border-line px-6 py-7">
            <div className="flex items-end gap-1">
              <span className="font-display text-[24px] font-extrabold tracking-tight text-ink-900">SARTHI</span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-brand">
                <path d="M12 2l1.5 6 6 1.5-6 1.5L12 17l-1.5-6-6-1.5 6-1.5z" fill="currentColor" />
              </svg>
            </div>
            <div className="mt-1.5 text-[10px] font-bold tracking-[0.2em] text-ink-muted">
              HR MANAGEMENT SYSTEM
            </div>
          </div>

          {/* Nav */}
          <nav className="flex-1 overflow-y-auto px-3 py-4">
            <ul className="space-y-1">
              {items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                        active
                          ? "bg-brand-light text-ink-900"
                          : "text-ink-secondary hover:bg-brand-light/50 hover:text-ink-900"
                      }`}
                    >
                      {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-brand" />}
                      <Icon className={active ? "text-ink-900" : "text-ink-muted"} size={18} />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Profile */}
          <div className="border-t border-line px-3 py-3">
            <div className="flex items-center gap-3 rounded-lg px-2 py-2">
              <div className="h-10 w-10 shrink-0 rounded-full bg-ink-900 text-white grid place-items-center text-[13px] font-bold">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold text-ink-900">{name || "User"}</div>
                <div className="truncate text-[11px] text-ink-muted">{designation || (role ?? "")}</div>
              </div>
              <button onClick={logout} aria-label="Logout" className="text-ink-muted hover:text-danger">
                <LogoutIcon size={18} />
              </button>
            </div>
          </div>

          {/* Slogan */}
          <div className="relative mx-3 mb-3 overflow-hidden rounded-lg bg-ink-900 px-4 py-3.5">
            <div className="text-[13px] font-semibold leading-snug text-white">
              Together We Build
              <br />
              <span className="text-brand-400">A Better Tomorrow</span>
            </div>
            <svg className="absolute -bottom-2 -right-2 text-brand/60" width="38" height="38" viewBox="0 0 24 24" fill="currentColor">
              <path d="M0 24V8l16 16z" />
            </svg>
          </div>
        </div>
      </aside>

      {open && <div className="fixed inset-0 z-30 bg-black/20 md:hidden" onClick={() => setOpen(false)} />}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col h-screen">
        <header className="shrink-0 z-20 flex h-16 items-center justify-between border-b border-line bg-background px-5 md:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="md:hidden text-ink shrink-0"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <MenuIcon size={22} />
            </button>
          </div>
          <div className="flex items-center gap-4">
            <button className="relative text-ink-secondary hover:text-ink" aria-label="Notifications">
              <BellIcon size={20} />
              <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-brand" />
            </button>
            <div className="h-9 w-9 rounded-full bg-ink text-white grid place-items-center text-[12px] font-semibold">
              {initials}
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto px-5 py-6 md:px-8 md:py-7">{children}</main>
      </div>
    </div>
  );
}
