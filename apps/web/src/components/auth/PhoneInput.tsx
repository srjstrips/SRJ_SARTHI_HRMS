"use client";
import { forwardRef, type InputHTMLAttributes } from "react";
import { ChatIcon, FIELD_BOX, FIELD_INPUT } from "./TextField";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  value: string;
  onChange: (v: string) => void;
  error?: boolean;
};

/** +91 WhatsApp number field. */
export const PhoneInput = forwardRef<HTMLInputElement, Props>(
  ({ value, onChange, error, disabled, ...rest }, ref) => (
    <div className={`${FIELD_BOX} !items-stretch ${error ? "border-danger" : "border-[#E0D8CE]"} ${disabled ? "opacity-60" : ""}`}>
      <div className="flex items-center gap-2 border-r-[1.5px] border-[#E0D8CE] px-4 text-[16px] font-bold text-ink">
        <span className="text-ink-secondary"><ChatIcon size={18} /></span>
        +91
      </div>
      <input
        ref={ref}
        inputMode="numeric"
        maxLength={10}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 10))}
        disabled={disabled}
        className={`${FIELD_INPUT} pl-4`}
        {...rest}
      />
    </div>
  ),
);
PhoneInput.displayName = "PhoneInput";
