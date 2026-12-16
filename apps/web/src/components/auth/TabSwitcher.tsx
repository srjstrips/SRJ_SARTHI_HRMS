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
      className="flex w-full gap-1 rounded-[10px] border border-[#e5e7eb] bg-[#f9fafb] p-1"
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
            className={`flex h-10 flex-1 items-center justify-center rounded-[8px] text-[14px] font-semibold transition-all duration-200 ${
              active
                ? "bg-white text-ink shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                : "text-ink-muted hover:text-ink"
            } disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

