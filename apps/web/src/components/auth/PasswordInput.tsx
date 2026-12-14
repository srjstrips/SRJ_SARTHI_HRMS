"use client";
import { forwardRef, useState, type InputHTMLAttributes } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & { error?: boolean };

export const PasswordInput = forwardRef<HTMLInputElement, Props>(
  ({ error, disabled, className, ...rest }, ref) => {
    const [show, setShow] = useState(false);
    return (
      <div
        className={`flex h-11 items-center overflow-hidden rounded-[10px] bg-surface border-[1.5px] transition-colors ${
          error ? "border-danger" : "border-[var(--border)]"
        } focus-within:border-brand-500 focus-within:shadow-[0_0_0_3px_rgba(255,135,3,0.15)] ${disabled ? "opacity-60" : ""}`}
      >
        <span className="pl-3 text-ink-muted">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </span>
        <input
          ref={ref}
          type={show ? "text" : "password"}
          disabled={disabled}
          className="min-w-0 flex-1 bg-transparent px-3 text-[14px] text-ink outline-none placeholder:text-ink-muted"
          {...rest}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="px-3 text-ink-muted hover:text-ink"
        >
          {show ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
              <path d="M1 1l22 22" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = "PasswordInput";

export function passwordStrength(pw: string): 0 | 1 | 2 | 3 | 4 {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
}

export function StrengthMeter({ value }: { value: 0 | 1 | 2 | 3 | 4 }) {
  const colors = ["bg-divider", "bg-danger", "bg-brand-400", "bg-warning", "bg-success"];
  const labels = ["", "Weak", "Okay", "Good", "Strong"];
  return (
    <div className="mt-1.5">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((b) => (
          <span
            key={b}
            className={`h-1.5 flex-1 rounded-full ${value >= b ? colors[value] : "bg-divider"}`}
          />
        ))}
      </div>
      {value > 0 && <p className="mt-1 text-[12px] text-ink-muted">Strength: {labels[value]}</p>}
    </div>
  );
}
