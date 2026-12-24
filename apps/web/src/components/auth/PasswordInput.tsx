"use client";
import { forwardRef, useState, type InputHTMLAttributes } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & { error?: boolean };

export const PasswordInput = forwardRef<HTMLInputElement, Props>(
  ({ error, disabled, className, ...rest }, ref) => {
    const [show, setShow] = useState(false);
    return (
      <div
        className={`flex h-[56px] items-center overflow-hidden rounded-[14px] bg-white border-[1.5px] transition-colors ${error ? "border-danger" : "border-[#E0D8CE]"} focus-within:border-brand-500 focus-within:shadow-[0_0_0_4px_rgba(194,65,12,0.10)] ${disabled ? "opacity-60" : ""}`}
      >
        <span className="pl-5 text-ink-muted">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </span>
        <input
          ref={ref}
          type={show ? "text" : "password"}
          disabled={disabled}
          className="min-w-0 flex-1 bg-transparent px-4 text-[1.0625rem] text-ink outline-none placeholder:text-[#A8A29E]"
          {...rest}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="mr-1.5 h-[44px] rounded-[10px] bg-[#F5F2EE] px-5 text-base font-bold text-ink hover:bg-[#EDE7DF]"
        >
          {show ? "Hide" : "Show"}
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
      {value > 0 && <p className="mt-1 text-base text-ink-muted">Strength: {labels[value]}</p>}
    </div>
  );
}
