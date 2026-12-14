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
      className={`flex h-11 items-center overflow-hidden rounded-[10px] bg-surface border-[1.5px] transition-colors ${
        error ? "border-danger" : "border-[var(--border)]"
      } focus-within:border-brand-500 focus-within:shadow-[0_0_0_3px_rgba(255,135,3,0.15)] ${disabled ? "opacity-60" : ""}`}
    >
      {leftIcon && <span className="pl-3 text-ink-muted">{leftIcon}</span>}
      <input
        ref={ref}
        disabled={disabled}
        className="min-w-0 flex-1 bg-transparent px-3 text-[14px] text-ink outline-none placeholder:text-ink-muted"
        {...rest}
      />
      {rightSlot}
    </div>
  ),
);
TextField.displayName = "TextField";

export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-ink-secondary">
      {children}
    </label>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p aria-live="polite" className="mt-1 text-[12px] text-danger">
      {children}
    </p>
  );
}
