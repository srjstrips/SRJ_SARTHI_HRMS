"use client";
import { useEffect, useState } from "react";
import { feedApi, personLine, timeAgo, type Person, type Post } from "./lib";
import { Avatar, CloseIcon } from "./bits";

function useEscape(onClose: () => void) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [onClose]);
}

/** Full-screen dimmed overlay with a close button, used for the post detail. */
export function DetailOverlay({ onClose, children, wide }: { onClose: () => void; children: React.ReactNode; wide: boolean }) {
  useEscape(onClose);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-0 sm:items-center sm:p-6" onClick={onClose}>
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="fixed right-3 top-3 z-[60] flex h-10 w-10 items-center justify-center rounded-full border border-white/50 bg-black/40 text-white hover:bg-black/60"
      >
        <CloseIcon size={18} />
      </button>
      <div
        className={`w-full overflow-hidden bg-card sm:rounded-2xl sm:border sm:border-line ${wide ? "max-w-[1180px]" : "max-w-[640px]"}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

export function ViewersModal({ post, onClose }: { post: Post; onClose: () => void }) {
  useEscape(onClose);
  const [rows, setRows] = useState<(Person & { seenAt: string })[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    feedApi.viewers(post.id).then(setRows).catch((e) => setError((e as Error).message));
  }, [post.id]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-line bg-card" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h3 className="font-heading text-[1.125rem] font-semibold text-ink">
            Seen by {rows ? rows.length : post.viewCount}
          </h3>
          <button type="button" aria-label="Close" onClick={onClose} className="text-ink-muted hover:text-ink"><CloseIcon size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {error && <p className="py-6 text-center text-[1.125rem] text-ink-secondary">{error}</p>}
          {!error && !rows && <p className="py-6 text-center text-[1.125rem] text-ink-muted">Loading…</p>}
          {rows && rows.length === 0 && <p className="py-6 text-center text-[1.125rem] text-ink-muted">Nobody has seen this yet.</p>}
          <ul className="space-y-3">
            {rows?.map((r) => (
              <li key={r.id} className="flex items-center gap-3">
                <Avatar name={r.name} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[1.125rem] font-medium text-ink">{r.name}</div>
                  <div className="truncate text-[1.125rem] text-ink-muted">{personLine(r)}</div>
                </div>
                <span className="shrink-0 text-[1.125rem] text-ink-muted">{timeAgo(r.seenAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
