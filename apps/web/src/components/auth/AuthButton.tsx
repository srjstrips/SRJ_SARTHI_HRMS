"use client";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

type Variant = "primary" | "ghost" | "soft";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  loadingText?: string;
  variant?: Variant;
  /** Show a → after the label */
  arrow?: boolean;
  children: ReactNode;
};

export const AuthButton = forwardRef<HTMLButtonElement, Props>(
  ({ loading, loadingText, variant = "primary", arrow, disabled, children, className, ...rest }, ref) => {
    const base =
      "relative inline-flex h-12 w-full items-center justify-center gap-2 rounded-[12px] text-[16px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60";
    const styles =
      variant === "primary"
        ? "bg-brand text-white shadow-[0_10px_22px_-10px_rgba(194,65,12,0.6)] hover:bg-brand-600"
        : variant === "soft"
          ? "border-[1.5px] border-[#FED7AA] bg-[#FFF8F1] text-brand-600 hover:bg-[#FFEFE0]"
          : "bg-transparent text-ink hover:bg-surface";
    return (
      <button ref={ref} disabled={disabled || loading} className={`${base} ${styles} ${className ?? ""}`} {...rest}>
        {loading && <span aria-hidden className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
        <span>{loading ? loadingText ?? "Please wait…" : children}</span>
        {arrow && !loading && (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        )}
      </button>
    );
  },
);
AuthButton.displayName = "AuthButton";
