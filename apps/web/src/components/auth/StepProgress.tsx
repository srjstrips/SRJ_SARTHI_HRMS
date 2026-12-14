"use client";

export function StepProgress({
  steps,
  current,
}: {
  steps: readonly string[];
  current: number;
}) {
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        {steps.map((_, i) => (
          <div
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors ${i <= current ? "bg-brand-500" : "bg-[var(--border)]"}`}
          />
        ))}
      </div>
      <div className="flex gap-2 text-[13px]">
        {steps.map((label, i) => (
          <div key={label} className="flex-1 text-center">
            <span className={i === current ? "font-semibold text-brand-500" : "font-medium text-ink-muted"}>
              {label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
