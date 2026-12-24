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
      className={`flex h-[56px] items-center overflow-hidden rounded-[14px] bg-white border-[1.5px] transition-colors ${error ? "border-danger" : "border-[#E0D8CE]"} focus-within:border-brand-500 focus-within:shadow-[0_0_0_4px_rgba(194,65,12,0.10)] ${disabled ? "opacity-60" : ""}`}
    >
      {leftIcon && <span className="pl-5 text-ink-muted">{leftIcon}</span>}
      <input
        ref={ref}
        disabled={disabled}
        className="min-w-0 flex-1 bg-transparent px-4 text-[1.0625rem] text-ink outline-none placeholder:text-[#A8A29E]"
        {...rest}
      />
      {rightSlot}
    </div>
  ),
);
TextField.displayName = "TextField";

export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-2.5 block text-[1.0625rem] font-bold text-ink">
      {children}
    </label>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p aria-live="polite" className="mt-1.5 text-base font-bold text-danger">
      {children}
    </p>
  );
}

/** Small icons used inside the auth fields. */
export function UserIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}
export function LockIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
export function ChatIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z" />
    </svg>
  );
}

/** "New here?" style divider between the main button and the secondary one. */
export function AuthDivider({ children }: { children: ReactNode }) {
  return (
    <div className="my-7 flex items-center gap-4 text-base text-[#A8A29E]" role="separator">
      <span className="h-px flex-1 bg-[#E7E1D8]" />
      {children}
      <span className="h-px flex-1 bg-[#E7E1D8]" />
    </div>
  );
}

/** Page heading inside the auth card. */
export function AuthHeading({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-[2rem] font-bold leading-tight tracking-tight text-ink sm:text-[2.5rem]">{title}</h1>
      {subtitle && <p className="mt-2 text-[1.125rem] text-ink-secondary">{subtitle}</p>}
    </div>
  );
}
