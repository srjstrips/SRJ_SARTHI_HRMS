"use client";
import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";
import { registerWebPush, disableWebPush, getPushState, type PushState } from "@/lib/firebase";

const input =
  "w-full min-h-[44px] rounded-[12px] border border-line bg-white px-3 text-base text-ink focus:border-brand-500 focus:outline-none";
const card = "rounded-[16px] border border-line bg-white p-4 space-y-3";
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
      if (state === "on") {
        setState(await disableWebPush());
      } else {
        const token = await registerWebPush();
        setState(token ? "on" : await getPushState());
      }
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

/** Sends a WhatsApp OTP to the user's own registered number; shared by the two cards below. */
function useMyOtp() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  async function send(): Promise<string | null> {
    setSending(true);
    try {
      const r = await apiJson<{ phone: string }>("/auth/me/otp/send", { method: "POST" });
      setSentTo(r.phone); setWait(30);
      return null;
    } catch (e) { return (e as Error).message; } finally { setSending(false); }
  }
  return { sentTo, wait, sending, send, reset: () => { setSentTo(null); setWait(0); } };
}

function OtpField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="block space-y-1">
      <span className="text-base font-medium text-ink-secondary">WhatsApp OTP</span>
      <input
        inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit OTP"
        className={`${input} ${value ? "tracking-[0.3em]" : ""}`} value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      />
    </label>
  );
}

function SendOtpLine({ otp, onError }: { otp: ReturnType<typeof useMyOtp>; onError: (m: string) => void }) {
  return (
    <p className="text-base text-ink-muted">
      OTP sent on WhatsApp to {otp.sentTo}.{" "}
      {otp.wait > 0 ? (
        <span>Resend in {otp.wait}s</span>
      ) : (
        <button type="button" className="font-semibold text-brand-700 underline" disabled={otp.sending}
          onClick={async () => { const err = await otp.send(); if (err) onError(err); }}>
          Resend OTP
        </button>
      )}
    </p>
  );
}

function ResetPasswordOtp() {
  const otp = useMyOtp();
  const [code, setCode] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  async function sendOtp() {
    setMsg(null);
    const err = await otp.send();
    if (err) setMsg({ text: err, ok: false });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== 6) return setMsg({ text: "Enter the 6-digit OTP", ok: false });
    if (next.length < 6) return setMsg({ text: "Min 6 characters", ok: false });
    if (next !== confirm) return setMsg({ text: "New passwords do not match", ok: false });
    setBusy(true); setMsg(null);
    try {
      await apiJson("/auth/me/reset-password", { method: "POST", body: JSON.stringify({ otp: code, newPassword: next }) });
      setMsg({ text: "Password reset successfully!", ok: true });
      setCode(""); setNext(""); setConfirm(""); otp.reset();
    } catch (err) {
      setMsg({ text: (err as Error).message, ok: false });
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className={card}>
      <div>
        <h2 className="text-[1.125rem] font-bold text-ink">Forgot your password?</h2>
        <p className="text-base text-ink-muted">Reset it with an OTP on your registered WhatsApp number.</p>
      </div>
      {!otp.sentTo ? (
        <>
          {msg && <p className={`text-base ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</p>}
          <button type="button" onClick={sendOtp} disabled={otp.sending} className={btn}>
            {otp.sending ? "Sending…" : "Send OTP on WhatsApp"}
          </button>
        </>
      ) : (
        <>
          <SendOtpLine otp={otp} onError={(m) => setMsg({ text: m, ok: false })} />
          <OtpField value={code} onChange={setCode} />
          <label className="block space-y-1">
            <span className="text-base font-medium text-ink-secondary">New password</span>
            <input type="password" autoComplete="new-password" className={input} value={next} onChange={(e) => setNext(e.target.value)} />
          </label>
          <label className="block space-y-1">
            <span className="text-base font-medium text-ink-secondary">Confirm new password</span>
            <input type="password" autoComplete="new-password" className={input} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
          {msg && <p className={`text-base ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</p>}
          <button type="submit" disabled={busy} className={btn}>{busy ? "Saving…" : "Reset password"}</button>
        </>
      )}
    </form>
  );
}

function ChangeUsernameOtp() {
  const otp = useMyOtp();
  const [current, setCurrent] = useState<string | null>(null);
  const [wanted, setWanted] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    apiJson<{ username: string }>("/users/me").then((u) => setCurrent(u.username)).catch(() => {});
  }, []);

  function check(): string | null {
    const v = wanted.trim();
    if (v.length < 3) return "Username must be at least 3 characters";
    if (!/^[a-zA-Z0-9_.]+$/.test(v)) return "Use only letters, numbers, _ and .";
    if (v === current) return "This is already your username";
    return null;
  }

  async function sendOtp() {
    const bad = check();
    if (bad) return setMsg({ text: bad, ok: false });
    setMsg(null);
    const err = await otp.send();
    if (err) setMsg({ text: err, ok: false });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const bad = check();
    if (bad) return setMsg({ text: bad, ok: false });
    if (code.length !== 6) return setMsg({ text: "Enter the 6-digit OTP", ok: false });
    setBusy(true); setMsg(null);
    try {
      const r = await apiJson<{ username: string }>("/auth/me/change-username", {
        method: "POST", body: JSON.stringify({ otp: code, newUsername: wanted.trim() }),
      });
      setCurrent(r.username);
      setMsg({ text: `Username changed. Log in with "${r.username}" from now on.`, ok: true });
      setWanted(""); setCode(""); otp.reset();
    } catch (err) {
      setMsg({ text: (err as Error).message, ok: false });
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className={card}>
      <div>
        <h2 className="text-[1.125rem] font-bold text-ink">Username</h2>
        <p className="text-base text-ink-muted">
          Your username is <span className="font-bold text-ink">{current ?? "…"}</span>. You can change it with a WhatsApp OTP.
        </p>
      </div>
      <label className="block space-y-1">
        <span className="text-base font-medium text-ink-secondary">New username</span>
        <input autoComplete="off" className={input} value={wanted} disabled={!!otp.sentTo}
          onChange={(e) => setWanted(e.target.value)} placeholder="letters, numbers, _ or ." />
      </label>
      {!otp.sentTo ? (
        <>
          {msg && <p className={`text-base ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</p>}
          <button type="button" onClick={sendOtp} disabled={otp.sending} className={btn}>
            {otp.sending ? "Sending…" : "Send OTP on WhatsApp"}
          </button>
        </>
      ) : (
        <>
          <SendOtpLine otp={otp} onError={(m) => setMsg({ text: m, ok: false })} />
          <OtpField value={code} onChange={setCode} />
          {msg && <p className={`text-base ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</p>}
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className={btn}>{busy ? "Saving…" : "Change username"}</button>
            <button type="button" className="min-h-[44px] rounded-[12px] border border-line px-5 text-base font-semibold text-ink"
              onClick={() => { otp.reset(); setCode(""); setMsg(null); }}>Cancel</button>
          </div>
        </>
      )}
    </form>
  );
}

function ChangeNumberOtp() {
  const [current, setCurrent] = useState<string | null>(null);
  const [wanted, setWanted] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    apiJson<{ profile?: { contactNumber?: string } }>("/users/me")
      .then((u) => setCurrent(u.profile?.contactNumber ?? null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  function check(): string | null {
    if (!/^\d{10}$/.test(wanted)) return "Enter a valid 10-digit mobile number";
    if (wanted === current) return "This is already your registered number";
    return null;
  }

  async function sendOtp() {
    const bad = check();
    if (bad) return setMsg({ text: bad, ok: false });
    setMsg(null); setSending(true);
    try {
      const r = await apiJson<{ phone: string }>("/auth/me/change-number/send", {
        method: "POST", body: JSON.stringify({ newPhone: wanted }),
      });
      setSentTo(r.phone); setWait(30);
    } catch (e) {
      setMsg({ text: (e as Error).message, ok: false });
    } finally { setSending(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const bad = check();
    if (bad) return setMsg({ text: bad, ok: false });
    if (code.length !== 6) return setMsg({ text: "Enter the 6-digit OTP", ok: false });
    setBusy(true); setMsg(null);
    try {
      const r = await apiJson<{ phone: string }>("/auth/me/change-number/verify", {
        method: "POST", body: JSON.stringify({ otp: code, newPhone: wanted }),
      });
      setCurrent(wanted);
      setMsg({ text: `Mobile number updated to ${r.phone}.`, ok: true });
      setWanted(""); setCode(""); setSentTo(null); setWait(0);
    } catch (err) {
      setMsg({ text: (err as Error).message, ok: false });
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className={card}>
      <div>
        <h2 className="text-[1.125rem] font-bold text-ink">Mobile number</h2>
        <p className="text-base text-ink-muted">
          Your registered number is{" "}
          <span className="font-bold text-ink">{current ? `******${current.slice(-4)}` : "…"}</span>.
          Changing it sends an OTP to the <span className="font-semibold">new</span> number to confirm you own it.
        </p>
      </div>
      <label className="block space-y-1">
        <span className="text-base font-medium text-ink-secondary">New mobile number</span>
        <input
          inputMode="numeric" autoComplete="off" maxLength={10} className={input} value={wanted} disabled={!!sentTo}
          onChange={(e) => setWanted(e.target.value.replace(/\D/g, "").slice(0, 10))}
          placeholder="10-digit WhatsApp number"
        />
      </label>
      {!sentTo ? (
        <>
          {msg && <p className={`text-base ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</p>}
          <button type="button" onClick={sendOtp} disabled={sending || wanted.length !== 10} className={btn}>
            {sending ? "Sending…" : "Send OTP on WhatsApp"}
          </button>
        </>
      ) : (
        <>
          <p className="text-base text-ink-muted">
            OTP sent on WhatsApp to {sentTo}.{" "}
            {wait > 0 ? (
              <span>Resend in {wait}s</span>
            ) : (
              <button type="button" className="font-semibold text-brand-700 underline" disabled={sending} onClick={sendOtp}>
                Resend OTP
              </button>
            )}
          </p>
          <OtpField value={code} onChange={setCode} />
          {msg && <p className={`text-base ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</p>}
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className={btn}>{busy ? "Saving…" : "Change number"}</button>
            <button type="button" className="min-h-[44px] rounded-[12px] border border-line px-5 text-base font-semibold text-ink"
              onClick={() => { setSentTo(null); setWait(0); setCode(""); setMsg(null); }}>Cancel</button>
          </div>
        </>
      )}
    </form>
  );
}

export default function AccountPage() {
  return (
    <div className="max-w-5xl space-y-4 p-5">
      <h1 className="text-[1.25rem] font-semibold text-ink">My account</h1>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Notifications />
        <ChangeUsernameOtp />
        <ChangeNumberOtp />
        <ChangePassword />
        <ResetPasswordOtp />
      </div>
    </div>
  );
}
