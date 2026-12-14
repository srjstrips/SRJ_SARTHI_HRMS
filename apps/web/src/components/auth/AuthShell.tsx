"use client";
import type { ReactNode } from "react";

export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2">
      {/* LEFT hero — hidden on mobile; a compact brand strip is shown there instead */}
      <aside
        className="relative hidden overflow-hidden lg:flex lg:items-center lg:justify-center"
        style={{
          background:
            "linear-gradient(135deg, var(--ink-900) 0%, var(--ink-800) 100%)",
        }}
      >
        {/* Decorative orange glow blobs */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full"
          style={{ background: "radial-gradient(circle, rgba(255,135,3,0.25) 0%, rgba(255,135,3,0) 70%)" }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-32 h-[32rem] w-[32rem] rounded-full"
          style={{ background: "radial-gradient(circle, rgba(255,135,3,0.18) 0%, rgba(255,135,3,0) 70%)" }}
        />

        <div className="relative z-10 mx-auto flex max-w-md flex-col items-start px-10 text-white">
          {/* Logo mark */}
          <div className="mb-8 flex items-end gap-1">
            <span className="font-display text-[20px] font-bold tracking-tight">SRJ</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="mb-0.5 text-brand-500">
              <path d="M12 2l1.5 6 6 1.5-6 1.5L12 17l-1.5-6-6-1.5 6-1.5z" fill="currentColor" />
            </svg>
          </div>

          <h1 className="font-display text-[48px] font-extrabold leading-none text-white">Sarthi</h1>
          <p className="mt-3 text-[18px] font-normal text-white/70">
            Your companion for everyday HR
          </p>

          <ul className="mt-10 space-y-4 text-[15px] text-white/85">
            {[
              "Attendance + Leave in one place",
              "Tasks, SOPs, Kaizen — tracked",
              "Teams stay in sync",
            ].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-500 text-white"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                <span>{t}</span>
              </li>
            ))}
          </ul>

          <p className="mt-16 text-[13px] font-medium uppercase tracking-[0.1em] text-brand-400">
            Together We Build A Better Tomorrow
          </p>
        </div>
      </aside>

      {/* RIGHT form slot */}
      <main className="flex min-h-screen flex-col bg-white">
        {/* Mobile brand strip */}
        <div
          className="flex h-40 w-full items-center justify-center lg:hidden"
          style={{
            background:
              "linear-gradient(135deg, var(--brand-500) 0%, var(--brand-600) 100%)",
          }}
        >
          <div className="flex items-end gap-1 text-white">
            <span className="font-display text-[34px] font-extrabold tracking-tight">Sarthi</span>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" className="mb-1">
              <path d="M12 2l1.5 6 6 1.5-6 1.5L12 17l-1.5-6-6-1.5 6-1.5z" />
            </svg>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 py-8 lg:px-12 lg:py-10">
          <div className="w-full max-w-[420px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
