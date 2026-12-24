"use client";
import type { ReactNode } from "react";

/** Pill switch used for Password / WhatsApp OTP and for Gender. */
export function TabSwitcher<T extends string>({
  value,
  onChange,
  options,
  disabled,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  disabled?: boolean;
  label?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex w-full gap-1 rounded-[12px] bg-[#F5F2EE] p-1" aria-disabled={disabled}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[9px] px-2 text-[15px] font-bold transition-all duration-200 ${
              active ? "bg-white text-brand shadow-[0_1px_4px_rgba(28,25,23,0.10)]" : "text-ink-secondary hover:text-ink"
            } disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
