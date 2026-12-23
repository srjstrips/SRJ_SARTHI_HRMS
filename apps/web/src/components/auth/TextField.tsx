"use client";
import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  error?: boolean;
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
};

export const TextField = forwardRef<HTMLInputElement, Props>(
  ({ error, leftIcon, rightSlot, disabled, ...rest }, ref) => (
    <div
      className={`flex h-[58px] items-center overflow-hidden rounded-[12px] bg-white border-2 transition-colors ${error ? "border-danger" : "border-[var(--input-border)]"} focus-within:border-brand-600 ${disabled ? "opacity-60" : ""}`}
    >
      {leftIcon && <span className="pl-3 text-ink-muted">{leftIcon}</span>}
      <input
        ref={ref}
        disabled={disabled}
        className="min-w-0 flex-1 bg-transparent px-4 text-[1.125rem] text-ink outline-none placeholder:text-ink-muted"
        {...rest}
      />
      {rightSlot}
    </div>
  ),
);
TextField.displayName = "TextField";

export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-[1.125rem] font-bold text-ink">
      {children}
    </label>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p aria-live="polite" className="mt-1.5 text-[1.125rem] font-bold text-danger">
      {children}
    </p>
  );
}
