"use client";
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/* ------------ Button ------------ */
type BtnVariant = "primary" | "secondary" | "ghost" | "danger";
type BtnSize = "sm" | "md" | "lg";
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize }>(
  ({ variant = "primary", size = "md", className, ...rest }, ref) => {
    const sizeCls = size === "sm" ? "min-h-[44px] px-4 text-[1rem]" : size === "lg" ? "min-h-[56px] px-6 text-[1.1875rem]" : "min-h-[52px] px-5 text-[1.125rem]";
    const styles =
      variant === "primary"
        ? "bg-brand text-white hover:bg-brand-hover"
        : variant === "secondary"
          ? "bg-white border-2 border-line text-ink-secondary hover:bg-surface"
          : variant === "ghost"
            ? "bg-transparent text-ink hover:bg-surface"
            : "bg-white border-2 border-[#FCA5A5] text-[#991B1B] hover:bg-[#FEE2E2]";
    return (
      <button
        ref={ref}
        className={cx(
          "inline-flex items-center justify-center gap-2 rounded-[12px] font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
          sizeCls,
          styles,
          className,
        )}
        {...rest}
      />
    );
  },
);
Button.displayName = "Button";

/* ------------ Input / Textarea / Select ------------ */
const fieldBase = "w-full h-[56px] rounded-[12px] border-2 border-[var(--input-border)] bg-white px-4 text-[1.1875rem] text-ink placeholder:text-ink-muted focus:border-brand-600 focus:outline-none";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...rest }, ref) => <input ref={ref} className={cx(fieldBase, className)} {...rest} />,
);
Input.displayName = "Input";

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...rest }, ref) => <textarea ref={ref} className={cx(fieldBase, "h-auto py-3 min-h-[110px]", className)} {...rest} />,
);
Textarea.displayName = "Textarea";

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...rest }, ref) => (
    <select ref={ref} className={cx(fieldBase, "pr-8 appearance-none", className)} {...rest}>
      {children}
    </select>
  ),
);
Select.displayName = "Select";

export function Field({ label, children, hint, error }: { label: string; children: React.ReactNode; hint?: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[1.0625rem] font-bold text-ink">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-[1rem] text-ink-muted">{hint}</span>}
      {error && <span className="mt-1 block text-[1rem] font-bold text-danger">{error}</span>}
    </label>
  );
}

/* ------------ Card ------------ */
export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cx("rounded-[16px] border border-line bg-card", className)}>{children}</div>;
}
export function CardHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-divider px-5 py-4">
      <h3 className="font-display text-[1.375rem] font-bold text-ink">{title}</h3>
      {action}
    </div>
  );
}

/* ------------ KPI ------------ */
export function Kpi({
  label,
  value,
  icon,
  viewHref,
  onView,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  viewHref?: string;
  onView?: () => void;
}) {
  return (
    <div className="group rounded-[16px] border border-line bg-white px-5 py-4 flex items-center gap-4">
      <div className="h-14 w-14 shrink-0 rounded-[14px] bg-[#FFEDD5] grid place-items-center text-brand-600">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[1.0625rem] text-ink-muted">{label}</div>
        <div className="font-display text-[2.5rem] font-bold leading-tight text-ink">{value}</div>
      </div>
      {(viewHref || onView) && (
        viewHref ? (
          <a href={viewHref} className="shrink-0 text-[1.0625rem] font-bold text-brand-600 underline">
            View →
          </a>
        ) : (
          <button onClick={onView} className="shrink-0 text-[1.0625rem] font-bold text-brand-600 underline">
            View →
          </button>
        )
      )}
    </div>
  );
}

/* ------------ Badge ------------ */
type BadgeTone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";
export function Badge({ tone = "neutral", children, className }: { tone?: BadgeTone; children: React.ReactNode; className?: string }) {
  const map: Record<BadgeTone, string> = {
    neutral: "bg-[#F5F5F4] text-[#44403C]",
    brand: "bg-[#FFEDD5] text-[#9A3412]",
    success: "bg-[#DCFCE7] text-[#166534]",
    warning: "bg-[#FEF3C7] text-[#92400E]",
    danger: "bg-[#FEE2E2] text-[#991B1B]",
    info: "bg-[#DBEAFE] text-[#1E40AF]",
  };
  return (
    <span className={cx("inline-flex items-center rounded-full px-3 py-1 text-[0.9375rem] font-bold", map[tone], className)}>
      {children}
    </span>
  );
}

/* ------------ Status dot ------------ */
export function StatusDot({ tone = "brand" }: { tone?: "brand" | "success" | "warning" | "danger" | "muted" }) {
  const map = {
    brand: "bg-brand",
    success: "bg-success",
    warning: "bg-warning",
    danger: "bg-danger",
    muted: "bg-ink-muted",
  };
  return <span className={cx("inline-block h-2 w-2 rounded-full", map[tone])} />;
}

/* ------------ Table ------------ */
export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cx("overflow-x-auto rounded-[16px] border border-line bg-card", className)}>
      <table className="w-full text-[1.0625rem]">{children}</table>
    </div>
  );
}
export function Thead({ children }: { children: React.ReactNode }) {
  return <thead className="bg-background text-[0.9375rem] text-ink-muted">{children}</thead>;
}
export function Th({ children, className, align = "left" }: { children?: React.ReactNode; className?: string; align?: "left" | "right" | "center" }) {
  return <th className={cx("px-4 py-3.5 font-bold", align === "left" && "text-left", align === "right" && "text-right", align === "center" && "text-center", className)}>{children}</th>;
}
export function Tr({ children, className }: { children: React.ReactNode; className?: string }) {
  return <tr className={cx("border-t border-divider hover:bg-kpi/60", className)}>{children}</tr>;
}
export function Td({ children, className, align = "left" }: { children?: React.ReactNode; className?: string; align?: "left" | "right" | "center" }) {
  return <td className={cx("px-4 py-3.5 text-ink", align === "right" && "text-right", align === "center" && "text-center", className)}>{children}</td>;
}

/* ------------ Modal ------------ */
export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-[16px] border border-line bg-card shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-divider px-5 py-3.5">
          <h3 className="font-display text-[1.375rem] font-bold">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-[10px] text-[1.25rem] text-ink-secondary hover:bg-surface">✕</button>
        </div>
        <div className="p-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-divider px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/* ------------ PageHeader ------------ */
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h1 className="font-display text-[1.6875rem] font-bold leading-tight text-ink sm:text-[2.25rem]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[1.0625rem] text-ink-muted sm:text-[1.1875rem]">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ------------ Empty state ------------ */
export function EmptyState({ title, hint, icon }: { title: string; hint?: string; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      {icon && <div className="mb-3 text-ink-muted">{icon}</div>}
      <p className="text-[1.1875rem] font-bold text-ink">{title}</p>
      {hint && <p className="mt-1 text-[1.0625rem] text-ink-muted">{hint}</p>}
    </div>
  );
}
