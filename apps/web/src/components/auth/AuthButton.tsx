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
      "relative inline-flex min-h-[62px] w-full items-center justify-center gap-2 rounded-[12px] text-[1.3125rem] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60";
    const styles =
      variant === "primary"
        ? "bg-brand text-white hover:bg-brand-600"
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
            className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white"
          />
        )}
        <span>{loading ? loadingText ?? "Please wait…" : children}</span>
      </button>
    );
  },
);
AuthButton.displayName = "AuthButton";
