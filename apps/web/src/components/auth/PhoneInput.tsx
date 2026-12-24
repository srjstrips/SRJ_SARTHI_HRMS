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
        className={`flex h-[56px] items-stretch overflow-hidden rounded-[14px] bg-white border-[1.5px] transition-colors ${error ? "border-danger" : "border-[#E0D8CE]"} focus-within:border-brand-500 focus-within:shadow-[0_0_0_4px_rgba(194,65,12,0.10)] ${disabled ? "opacity-60" : ""}`}
      >
        <div className="flex items-center gap-2 border-r-[1.5px] border-[#E0D8CE] bg-[#F5F2EE] px-4 text-[1.0625rem] font-semibold text-ink">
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
          className="min-w-0 flex-1 bg-transparent px-4 text-[1.0625rem] text-ink outline-none placeholder:text-[#A8A29E]"
          {...rest}
        />
      </div>
    );
  },
);
PhoneInput.displayName = "PhoneInput";
