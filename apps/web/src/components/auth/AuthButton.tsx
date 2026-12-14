"use client";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

type Variant = "primary" | "ghost";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  loadingText?: string;
  variant?: Variant;
  children: ReactNode;
};

export const AuthButton = forwardRef<HTMLButtonElement, Props>(
  ({ loading, loadingText, variant = "primary", disabled, children, className, ...rest }, ref) => {
    const base =
      "relative inline-flex h-12 w-full items-center justify-center gap-2 rounded-[10px] text-[16px] font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-60";
    const styles =
      variant === "primary"
        ? "bg-brand-500 text-white hover:bg-brand-600 hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(255,135,3,0.25)]"
        : "bg-transparent text-ink hover:bg-surface";
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={`${base} ${styles} ${className ?? ""}`}
        {...rest}
      >
        {loading && (
          <span
            aria-hidden
            className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
          />
        )}
        <span>{loading ? loadingText ?? "Please wait…" : children}</span>
      </button>
    );
  },
);
AuthButton.displayName = "AuthButton";
