"use client";
import type { ReactNode } from "react";

export const CARD = "rounded-[16px] border border-line bg-white";
export const BTN = "inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-[12px] px-[22px] text-[1.125rem] font-bold transition-colors disabled:opacity-50";
export const BTN_PRIMARY = `${BTN} bg-brand text-white hover:bg-brand-600`;
export const BTN_GREEN = `${BTN} bg-success text-white hover:brightness-95`;
export const BTN_OUTLINE = `${BTN} border-2 border-brand bg-white text-brand-600 hover:bg-brand-light`;
export const BTN_DANGER_OUTLINE = `${BTN} border-2 border-[#FCA5A5] bg-white text-[#991B1B] hover:bg-[#FEE2E2]`;

const TONES = {
  success: "bg-[#DCFCE7] text-[#166534]",
  warning: "bg-[#FEF3C7] text-[#92400E]",
  danger: "bg-[#FEE2E2] text-[#991B1B]",
  info: "bg-[#DBEAFE] text-[#1E40AF]",
  neutral: "bg-[#F5F5F4] text-[#44403C]",
  brand: "bg-[#FFEDD5] text-[#9A3412]",
} as const;
export type Tone = keyof typeof TONES;

export function Chip({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-[0.9375rem] font-bold ${TONES[tone]}`}>{children}</span>;
}

export function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function todayLong(): string {
  return new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

export function PageTitle({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[1.6875rem] font-bold leading-tight sm:text-[2.25rem]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[1.0625rem] text-ink-muted sm:text-[1.1875rem]">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-[12px] border-2 border-dashed border-line px-5 py-8 text-center">
      <p className="text-[1.1875rem] font-bold">{title}</p>
      {hint && <p className="mt-1 text-[1.0625rem] text-ink-muted">{hint}</p>}
    </div>
  );
}

export function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export function dueInfo(dueDate: string | null): { label: string; tone: Tone } | null {
  if (!dueDate) return null;
  const d = new Date(dueDate);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - today.getTime()) / 86400000);
  if (diff < 0) return { label: "Late", tone: "danger" };
  if (diff === 0) return { label: "Due today", tone: "warning" };
  if (diff === 1) return { label: "Due tomorrow", tone: "neutral" };
  return { label: `Due ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`, tone: "neutral" };
}

/** Big check/radio-style option card used by the new forms. */
export const FIELD_LABEL = "block text-[1.125rem] font-bold";
export const INPUT = "h-[58px] w-full rounded-[12px] border-2 border-[var(--input-border)] bg-white px-4 text-[1.25rem] text-ink focus:border-brand-600 focus:outline-none";
