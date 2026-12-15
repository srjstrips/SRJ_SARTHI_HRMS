"use client";
import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const FEATURES = [
  {
    title: "Attendance + Leave",
    sub: "in one place",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
  },
  {
    title: "Tasks, SOPs, Kaizen",
    sub: "— tracked",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
  },
  {
    title: "Teams stay in sync",
    sub: "",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
];

export default function AuthShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isSignup = pathname?.startsWith("/signup");

  // Lock page-level scroll on auth screens; the form panel below scrolls internally instead.
  useEffect(() => {
    const prevHtml = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
    };
  }, []);

  const cta = isSignup
    ? { kicker: "Already a member?", sub: "Sign in to your account", label: "Sign In", href: "/login" }
    : { kicker: "New here?", sub: "Create your account", label: "Sign Up", href: "/signup" };

  const ArrowIcon = (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );

  return (
    <div className={`grid h-screen w-full grid-cols-1 overflow-hidden lg:grid-cols-2 ${isSignup ? "lg:[direction:rtl]" : ""}`}>
      {/* Accent hero — swaps sides between login & signup (the "flip") */}
      <aside
        dir="ltr"
        className="relative hidden h-full min-w-0 overflow-hidden lg:flex lg:items-center lg:justify-center"
        style={{
          background: "linear-gradient(165deg, #FFFBF5 0%, var(--brand-50) 55%, var(--brand-100) 150%)",
        }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full"
          style={{ background: "radial-gradient(circle, rgba(255,135,3,0.12) 0%, rgba(255,135,3,0) 70%)" }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-32 h-[32rem] w-[32rem] rounded-full"
          style={{ background: "radial-gradient(circle, rgba(255,135,3,0.1) 0%, rgba(255,135,3,0) 70%)" }}
        />

        <div className="relative z-10 mx-auto flex w-full max-w-[360px] flex-col items-center px-8 text-center">
          <h1 className="font-display text-[42px] font-extrabold leading-none text-ink">Sarthi</h1>
          <p className="mt-2.5 text-[15.5px] font-normal text-ink-secondary">Your companion for everyday HR</p>

          <span aria-hidden className="mt-5 h-[3px] w-12 rounded-full bg-brand-500" />

          <ul className="mt-8 w-full space-y-4 text-left text-[14px] text-ink-secondary">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex items-center gap-3.5">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-brand-600 shadow-sm ring-1 ring-brand-500/30">
                  {f.icon}
                </span>
                <span className="leading-tight">
                  <span className="block font-semibold text-ink">{f.title}</span>
                  {f.sub && <span className="block text-ink-muted">{f.sub}</span>}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-8 flex w-full items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3.5 shadow-[0_8px_24px_rgba(230,117,10,0.15)] ring-1 ring-brand-500/15">
            <div className="text-left">
              <span className="inline-block rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-600">
                {cta.kicker}
              </span>
              <p className="mt-1.5 text-[13.5px] font-medium text-ink">{cta.sub}</p>
            </div>
            <Link
              href={cta.href}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-brand-500 px-4 text-[13.5px] font-semibold text-white shadow-[0_6px_18px_rgba(255,135,3,0.35)] transition-colors hover:bg-brand-600"
            >
              {cta.label}
              {ArrowIcon}
            </Link>
          </div>

          <div className="mt-8 flex w-full items-center gap-3">
            <span className="h-px flex-1 bg-brand-500/20" />
            <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-brand-600 shadow-sm ring-1 ring-brand-500/30">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
            <span className="h-px flex-1 bg-brand-500/20" />
          </div>

          <p className="mt-4 text-[12px] font-semibold uppercase leading-relaxed tracking-[0.1em] text-ink-muted">
            Together We Build A Better
            <br />
            <span className="text-brand-600">Tomorrow</span>
          </p>
        </div>
      </aside>

      {/* Form panel — swaps sides with the hero; scrolls internally so the page itself never does */}
      <main dir="ltr" className="no-scrollbar flex h-full min-w-0 flex-col overflow-y-auto overflow-x-hidden bg-white">
        <div className="flex shrink-0 items-center gap-2.5 px-6 pt-6 sm:px-10 sm:pt-8 lg:px-16">
          <img src="/srj-logo.png" alt="SRJ" className="h-6 w-auto" />
          <span className="h-4 w-px bg-[var(--border)]" />
          <span className="font-display text-[15px] font-bold tracking-tight text-ink">Sarthi</span>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 py-6 sm:px-10 lg:px-16 lg:py-8">
          <div className="w-full max-w-[460px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
