"use client";
import { useState } from "react";
import { initials } from "./lib";

type IconProps = { className?: string; size?: number; filled?: boolean };
const base = (size = 20) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

export const HeartIcon = ({ className, size, filled }: IconProps) => (
  <svg {...base(size)} fill={filled ? "currentColor" : "none"} className={className}>
    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />
  </svg>
);
export const CommentIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
);
export const EyeIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" /><circle cx="12" cy="12" r="3" /></svg>
);
export const PinIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4z" /></svg>
);
export const ShieldIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></svg>
);
export const ClockIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
);
export const PeopleIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>
);
export const ImageIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
);
export const VideoIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="m23 7-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" /></svg>
);
export const ReelIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><rect x="5" y="2" width="14" height="20" rx="2" /><path d="m10 9 5 3-5 3z" /></svg>
);
export const PlayIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="m7 4 13 8-13 8z" /></svg>
);
export const MoreIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>
);
export const ChevronLeft = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="m15 18-6-6 6-6" /></svg>
);
export const ChevronRight = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="m9 18 6-6-6-6" /></svg>
);
export const CloseIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="M18 6 6 18M6 6l12 12" /></svg>
);
export const MuteIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="M11 5 6 9H2v6h4l5 4zM23 9l-6 6M17 9l6 6" /></svg>
);
export const SoundIcon = ({ className, size }: IconProps) => (
  <svg {...base(size)} className={className}><path d="M11 5 6 9H2v6h4l5 4zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" /></svg>
);

const cx = (...p: (string | false | null | undefined)[]) => p.filter(Boolean).join(" ");

export function Avatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  return (
    <div
      className={cx(
        "flex shrink-0 items-center justify-center rounded-full border border-brand-100 bg-brand-light font-semibold text-brand",
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.32)) }}
      aria-hidden
    >
      {initials(name)}
    </div>
  );
}

/** Small outlined pill used for "Official notice", audience, expiry, etc. */
export function Chip({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "brand" | "dark";
  className?: string;
}) {
  const t =
    tone === "brand"
      ? "border-brand/40 bg-brand-light text-brand"
      : tone === "dark"
        ? "border-ink bg-white text-ink"
        : "border-line bg-white text-ink-secondary";
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[1.125rem] font-medium", t, className)}>
      {children}
    </span>
  );
}

/** Caption text with @mentions and #tags highlighted. Long text folds behind "more". */
export function RichText({ text, clamp, className }: { text: string; clamp?: number; className?: string }) {
  const [open, setOpen] = useState(false);
  const long = clamp !== undefined && (text.length > clamp || text.split("\n").length > 4);
  const shown = long && !open ? text.slice(0, clamp).replace(/\s+\S*$/, "") + "…" : text;
  const parts = shown.split(/([@#][\p{L}\p{N}_.]+)/u);
  return (
    <span className={cx("whitespace-pre-wrap break-words", className)}>
      {parts.map((p, i) =>
        /^[@#][\p{L}\p{N}_.]+$/u.test(p) ? (
          <span key={i} className="font-medium text-brand">{p}</span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
      {long && !open && (
        <button type="button" onClick={() => setOpen(true)} className="ml-1 font-medium text-ink-muted hover:text-ink">
          more
        </button>
      )}
    </span>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx(
        "relative h-7 w-12 shrink-0 rounded-full border transition-colors",
        on ? "border-brand bg-brand" : "border-line bg-divider",
      )}
    >
      <span
        className={cx(
          "absolute top-0.5 h-[22px] w-[22px] rounded-full bg-white shadow transition-all",
          on ? "left-[22px]" : "left-0.5",
        )}
      />
    </button>
  );
}

/** Simple dropdown menu anchored to a "…" button. */
export function MoreMenu({ items }: { items: { label: string; onClick: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <div className="relative">
      <button
        type="button"
        aria-label="More options"
        onClick={() => setOpen((v) => !v)}
        className="rounded-full p-1.5 text-ink-secondary hover:bg-sidebar hover:text-ink"
      >
        <MoreIcon size={18} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-lg border border-line bg-white py-1 shadow-lg">
            {items.map((it) => (
              <button
                key={it.label}
                type="button"
                onClick={() => { setOpen(false); it.onClick(); }}
                className={cx("block w-full px-3 py-2 text-left text-[1.125rem] hover:bg-sidebar", it.danger ? "text-danger" : "text-ink")}
              >
                {it.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
