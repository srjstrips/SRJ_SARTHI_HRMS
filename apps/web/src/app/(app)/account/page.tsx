"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { enablePush, disablePush, getPushState, type PushState } from "@/lib/push";

const input =
  "w-full min-h-[44px] rounded-[12px] border border-line bg-white px-3 text-base text-ink focus:border-brand-500 focus:outline-none";
const card = "rounded-[16px] border border-line bg-white p-5 space-y-4";
const btn =
  "min-h-[44px] rounded-[12px] bg-brand-600 px-5 text-base font-bold text-white hover:bg-brand-700 disabled:opacity-60";

function ChangePassword() {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  // Same rules as the mobile Profile screen.
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cur || !next) return setMsg({ text: "Fill in all fields", ok: false });
    if (next !== confirm) return setMsg({ text: "New passwords do not match", ok: false });
    if (next.length < 6) return setMsg({ text: "Min 6 characters", ok: false });
    setBusy(true); setMsg(null);
    try {
      await apiJson("/users/me/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: cur, newPassword: next }),
      });
      setMsg({ text: "Password changed successfully!", ok: true });
      setCur(""); setNext(""); setConfirm("");
    } catch (err) {
      setMsg({ text: (err as Error).message, ok: false });
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className={card}>
      <h2 className="text-[1.125rem] font-bold text-ink">Change password</h2>
      <label className="block space-y-1">
        <span className="text-base font-medium text-ink-secondary">Current password</span>
        <input type="password" autoComplete="current-password" className={input} value={cur} onChange={(e) => setCur(e.target.value)} />
      </label>
      <label className="block space-y-1">
        <span className="text-base font-medium text-ink-secondary">New password</span>
        <input type="password" autoComplete="new-password" className={input} value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <label className="block space-y-1">
        <span className="text-base font-medium text-ink-secondary">Confirm new password</span>
        <input type="password" autoComplete="new-password" className={input} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </label>
      {msg && <p className={`text-base ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</p>}
      <button type="submit" disabled={busy} className={btn}>{busy ? "Saving…" : "Change password"}</button>
    </form>
  );
}

function Notifications() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getPushState().then(setState); }, []);

  async function toggle() {
    setBusy(true);
    try {
      setState(state === "on" ? await disablePush() : await enablePush());
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  const text: Record<PushState, string> = {
    on: "Notifications are on for this browser.",
    off: "Get a notification for new tasks, approvals and messages.",
    denied: "Notifications are blocked. Allow them in your browser's site settings.",
    unsupported: "This browser does not support notifications.",
  };

  return (
    <section className={card}>
      <h2 className="text-[1.125rem] font-bold text-ink">Notifications</h2>
      <p className="text-base text-ink-muted">{state ? text[state] : "Checking…"}</p>
      {(state === "on" || state === "off") && (
        <button type="button" onClick={toggle} disabled={busy} className={btn}>
          {busy ? "Please wait…" : state === "on" ? "Turn off" : "Turn on notifications"}
        </button>
      )}
    </section>
  );
}

export default function AccountPage() {
  return (
    <div className="max-w-xl space-y-6 p-6">
      <h1 className="text-[1.25rem] font-semibold text-ink">My account</h1>
      <Notifications />
      <ChangePassword />
    </div>
  );
}
