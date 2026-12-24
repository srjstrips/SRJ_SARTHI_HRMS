"use client";
import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { FIELD_BOX, FIELD_INPUT, LockIcon } from "./TextField";

type Props = InputHTMLAttributes<HTMLInputElement> & { error?: boolean };

export const PasswordInput = forwardRef<HTMLInputElement, Props>(
  ({ error, disabled, className, ...rest }, ref) => {
    const [show, setShow] = useState(false);
    return (
      <div className={`${FIELD_BOX} ${error ? "border-danger" : "border-[#E0D8CE]"} ${disabled ? "opacity-60" : ""}`}>
        <span className="pl-4 text-ink-muted"><LockIcon size={20} /></span>
        <input ref={ref} type={show ? "text" : "password"} disabled={disabled} className={`${FIELD_INPUT} pl-3`} {...rest} />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="mr-1.5 h-9 rounded-[8px] bg-[#F5F2EE] px-3.5 text-[15px] font-bold text-ink hover:bg-[#EDE7DF]"
        >
          {show ? "Hide" : "Show"}
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = "PasswordInput";

export function passwordStrength(pw: string): 0 | 1 | 2 | 3 | 4 {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
}

/** Four bars under the password field (grey until the user types). */
export function StrengthMeter({ value }: { value: 0 | 1 | 2 | 3 | 4 }) {
  const colors = ["bg-[#E7E1D8]", "bg-danger", "bg-[#FB923C]", "bg-warning", "bg-success"];
  const labels = ["", "Weak", "Okay", "Good", "Strong"];
  return (
    <div className="mt-2.5">
      <div className="flex gap-1.5" aria-hidden>
        {[1, 2, 3, 4].map((b) => (
          <span key={b} className={`h-1 flex-1 rounded-full ${value >= b ? colors[value] : "bg-[#E7E1D8]"}`} />
        ))}
      </div>
      {value > 0 && <p className="mt-1.5 text-[14px] text-ink-muted">Strength: {labels[value]}</p>}
    </div>
  );
}
