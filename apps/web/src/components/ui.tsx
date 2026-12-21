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
    const sizeCls = size === "sm" ? "h-9 px-3 text-[13px]" : size === "lg" ? "h-12 px-6 text-[15px]" : "h-11 px-4 text-[14px]";
    const styles =
      variant === "primary"
        ? "bg-brand text-white hover:bg-brand-hover"
        : variant === "secondary"
          ? "bg-white border border-line text-ink hover:bg-sidebar"
          : variant === "ghost"
            ? "bg-transparent text-ink hover:bg-sidebar"
            : "bg-white border border-danger/40 text-danger hover:bg-danger/5";
    return (
      <button
        ref={ref}
        className={cx(
          "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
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
const fieldBase = "w-full h-11 rounded-lg border border-line bg-white px-3 text-[14px] text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...rest }, ref) => <input ref={ref} className={cx(fieldBase, className)} {...rest} />,
);
Input.displayName = "Input";

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...rest }, ref) => <textarea ref={ref} className={cx(fieldBase, "h-auto py-2.5 min-h-[90px]", className)} {...rest} />,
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
      <span className="mb-1.5 block text-[13px] text-ink-secondary">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-[12px] text-ink-muted">{hint}</span>}
      {error && <span className="mt-1 block text-[12px] text-danger">{error}</span>}
    </label>
  );
}

/* ------------ Card ------------ */
export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cx("rounded-card border border-line bg-card shadow-[0_1px_2px_rgba(16,24,40,0.04)]", className)}>{children}</div>;
}
export function CardHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-divider px-5 py-3">
      <h3 className="font-display text-[17px] font-medium text-ink">{title}</h3>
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
    <div className="group rounded-card border-2 border-line bg-white px-5 py-4 flex items-center gap-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-[0_8px_20px_rgba(16,24,40,0.1)]">
      <div className="h-12 w-12 shrink-0 rounded-full bg-brand-light grid place-items-center text-brand">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium text-ink-secondary">{label}</div>
        <div className="font-display text-[30px] font-extrabold leading-tight text-ink-900">{value}</div>
      </div>
      {(viewHref || onView) && (
        viewHref ? (
          <a href={viewHref} className="shrink-0 text-[13px] font-medium text-brand opacity-0 transition-opacity group-hover:opacity-100">
            View →
          </a>
        ) : (
          <button onClick={onView} className="shrink-0 text-[13px] font-medium text-brand opacity-0 transition-opacity group-hover:opacity-100">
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
    neutral: "bg-divider text-ink-secondary",
    brand: "bg-brand-light text-brand",
    success: "bg-success/10 text-success",
    warning: "bg-warning/10 text-warning",
    danger: "bg-danger/10 text-danger",
    info: "bg-[#EEF4FF] text-[#1D4ED8]",
  };
  return (
    <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-medium", map[tone], className)}>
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
    <div className={cx("overflow-x-auto rounded-card border border-line bg-card", className)}>
      <table className="w-full text-[14px]">{children}</table>
    </div>
  );
}
export function Thead({ children }: { children: React.ReactNode }) {
  return <thead className="bg-[#FAFAFA] text-[12px] uppercase tracking-wide text-ink-muted">{children}</thead>;
}
export function Th({ children, className, align = "left" }: { children?: React.ReactNode; className?: string; align?: "left" | "right" | "center" }) {
  return <th className={cx("px-4 py-3 font-medium", align === "left" && "text-left", align === "right" && "text-right", align === "center" && "text-center", className)}>{children}</th>;
}
export function Tr({ children, className }: { children: React.ReactNode; className?: string }) {
  return <tr className={cx("border-t border-divider hover:bg-kpi/60", className)}>{children}</tr>;
}
export function Td({ children, className, align = "left" }: { children?: React.ReactNode; className?: string; align?: "left" | "right" | "center" }) {
  return <td className={cx("px-4 py-3 text-ink", align === "right" && "text-right", align === "center" && "text-center", className)}>{children}</td>;
}

/* ------------ Modal ------------ */
export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-card border border-line bg-card shadow-sm" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-divider px-5 py-3">
          <h3 className="font-display text-[17px] font-medium">{title}</h3>
          <button onClick={onClose} className="text-ink-muted hover:text-ink">✕</button>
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
        <h1 className="font-display text-h1 text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-[14px] text-ink-secondary">{subtitle}</p>}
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
      <p className="text-[14px] font-medium text-ink">{title}</p>
      {hint && <p className="mt-1 text-[13px] text-ink-muted">{hint}</p>}
    </div>
  );
}
