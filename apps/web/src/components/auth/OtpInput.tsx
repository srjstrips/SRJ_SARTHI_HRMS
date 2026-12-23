"use client";
import { useEffect, useRef } from "react";

export function OtpInput({
  value,
  onChange,
  length = 6,
  disabled,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  disabled?: boolean;
  error?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    refs.current[0]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  function set(i: number, char: string) {
    const only = char.replace(/\D/g, "").slice(0, 1);
    const next = digits.slice();
    next[i] = only;
    onChange(next.join("").slice(0, length));
    if (only && i < length - 1) refs.current[i + 1]?.focus();
  }

  function onKey(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
    if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    if (e.key === "ArrowRight" && i < length - 1) refs.current[i + 1]?.focus();
  }

  function onPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    const idx = Math.min(pasted.length, length - 1);
    refs.current[idx]?.focus();
  }

  return (
    <div className="flex justify-center gap-2.5" aria-live="polite">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          inputMode="numeric"
          maxLength={1}
          value={d}
          onChange={(e) => set(i, e.target.value)}
          onKeyDown={(e) => onKey(i, e)}
          onPaste={onPaste}
          aria-label={`Digit ${i + 1}`}
          disabled={disabled}
          className={`h-12 w-12 rounded-[10px] bg-surface text-center text-[1.125rem] font-semibold text-ink outline-none transition-all ${
            error ? "border-[1.5px] border-danger" : "border-[1.5px] border-[var(--border)]"
          } focus:border-brand-500 focus:shadow-[0_0_0_3px_rgba(255,135,3,0.15)] disabled:opacity-60`}
        />
      ))}
    </div>
  );
}
