"use client";
import { forwardRef, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  value: string;
  onChange: (v: string) => void;
  error?: boolean;
};

export const PhoneInput = forwardRef<HTMLInputElement, Props>(
  ({ value, onChange, error, disabled, ...rest }, ref) => {
    return (
      <div
        className={`flex h-11 overflow-hidden rounded-[10px] bg-surface border-[1.5px] transition-colors ${
          error ? "border-danger" : "border-[var(--border)]"
        } focus-within:border-brand-500 focus-within:shadow-[0_0_0_3px_rgba(255,135,3,0.15)] ${disabled ? "opacity-60" : ""}`}
      >
        <div className="flex items-center gap-2 border-r-[1.5px] border-[var(--border)] bg-[color:var(--surface)] px-3 text-[1.125rem] font-medium text-ink">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="text-ink-muted">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
          </svg>
          +91
        </div>
        <input
          ref={ref}
          inputMode="numeric"
          maxLength={10}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 10))}
          disabled={disabled}
          className="min-w-0 flex-1 bg-transparent px-3 text-[1.125rem] text-ink outline-none placeholder:text-ink-muted"
          {...rest}
        />
      </div>
    );
  },
);
PhoneInput.displayName = "PhoneInput";
