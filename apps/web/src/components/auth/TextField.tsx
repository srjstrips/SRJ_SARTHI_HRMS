"use client";
import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";

// Sizes follow the SARTHI login / sign-up mockups.
export const FIELD_BOX =
  "flex h-12 items-center overflow-hidden rounded-[12px] border-[1.5px] bg-white transition-colors focus-within:border-brand-500 focus-within:shadow-[0_0_0_4px_rgba(194,65,12,0.10)]";
export const FIELD_INPUT =
  "h-full min-w-0 flex-1 bg-transparent px-3.5 text-[16px] text-ink outline-none placeholder:text-[#A8A29E]";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  error?: boolean;
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
};

export const TextField = forwardRef<HTMLInputElement, Props>(
  ({ error, leftIcon, rightSlot, disabled, ...rest }, ref) => (
    <div className={`${FIELD_BOX} ${error ? "border-danger" : "border-[#E0D8CE]"} ${disabled ? "opacity-60" : ""}`}>
      {leftIcon && <span className="pl-4 text-ink-muted">{leftIcon}</span>}
      <input ref={ref} disabled={disabled} className={`${FIELD_INPUT} ${leftIcon ? "pl-3" : "pl-4"}`} {...rest} />
      {rightSlot}
    </div>
  ),
);
TextField.displayName = "TextField";

export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-[16px] font-bold text-ink lg:text-[15px]">
      {children}
    </label>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p aria-live="polite" className="mt-1.5 text-[14px] font-semibold text-danger">
      {children}
    </p>
  );
}

/** Grey helper line under a field, with an optional (i) icon. */
export function FieldHint({ children, icon }: { children: ReactNode; icon?: boolean }) {
  return (
    <p className="mt-2 flex items-center gap-1.5 text-[14px] text-ink-muted">
      {icon && (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4M12 8h.01" />
        </svg>
      )}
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
export function LockIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
export function ChatIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z" />
    </svg>
  );
}

/** "New here?" style divider between the main button and the secondary one. */
export function AuthDivider({ children }: { children: ReactNode }) {
  return (
    <div className="my-6 flex items-center gap-4 text-[14px] text-[#A8A29E]" role="separator">
      <span className="h-px flex-1 bg-[#E7E1D8]" />
      {children}
      <span className="h-px flex-1 bg-[#E7E1D8]" />
    </div>
  );
}

/** Page heading inside the auth card. */
export function AuthHeading({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-[28px] font-bold leading-[34px] tracking-tight text-ink">{title}</h1>
      {subtitle && <p className="mt-2 text-[16px] text-ink-secondary">{subtitle}</p>}
    </div>
  );
}

/** Numbered section header: (1) PERSONAL ──────── */
export function AuthSection({ n, children, first }: { n: number; children: ReactNode; first?: boolean }) {
  return (
    <div className={`mb-5 flex items-center gap-3 ${first ? "mt-1" : "mt-9"}`}>
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#FFF1E6] text-[13px] font-bold text-brand">{n}</span>
      <span className="text-[13px] font-bold uppercase tracking-[0.14em] text-ink-secondary">{children}</span>
      <span className="h-px flex-1 bg-[#EFEAE3]" />
    </div>
  );
}

/** Soft orange secondary link-button ("New employee? Sign up", "Log in"). */
export const SOFT_LINK =
  "flex h-12 w-full items-center justify-center rounded-[12px] border-[1.5px] border-[#FED7AA] bg-[#FFF8F1] text-[16px] font-bold text-brand-600 hover:bg-[#FFEFE0]";
