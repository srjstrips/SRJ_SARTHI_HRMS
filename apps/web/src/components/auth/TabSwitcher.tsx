"use client";

export function TabSwitcher<T extends string>({
  value,
  onChange,
  options,
  disabled,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string }[];
  disabled?: boolean;
}) {
  return (
    <div
      role="tablist"
      className="flex w-full gap-1 rounded-[12px] border-2 border-line bg-[#F5F5F4] p-1"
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
            className={`flex min-h-[52px] flex-1 items-center justify-center rounded-[9px] text-[1.125rem] font-bold transition-all duration-200 ${
              active
                ? "bg-white text-brand-600 shadow-[0_1px_2px_rgba(28,25,23,0.08)]"
                : "text-ink-secondary hover:text-ink"
            } disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

