"use client";
import type { ReactNode } from "react";

export function TabSwitcher<T extends string>({
  value,
  onChange,
  options,
  disabled,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  disabled?: boolean;
}) {
  return (
    <div
      role="tablist"
      className="flex w-full gap-1 rounded-[16px] bg-[#F5F2EE] p-1.5"
      aria-disabled={disabled}
    >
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
            className={`flex min-h-[52px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[12px] px-2 text-base font-bold sm:gap-2.5 sm:text-[1.0625rem] transition-all duration-200 ${
              active
                ? "bg-white text-brand shadow-[0_2px_8px_rgba(28,25,23,0.08)]"
                : "text-ink-secondary hover:text-ink"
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

