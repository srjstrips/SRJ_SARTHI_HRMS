"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TabSwitcher } from "@/components/auth/TabSwitcher";
import { TextField, FieldLabel, FieldError, UserIcon, LockIcon, ChatIcon, AuthDivider, AuthHeading, FieldHint, SOFT_LINK } from "@/components/auth/TextField";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { PhoneInput } from "@/components/auth/PhoneInput";
import { OtpInput } from "@/components/auth/OtpInput";
import { AuthButton } from "@/components/auth/AuthButton";
import { markSessionOnly } from "@/lib/session";
import { registerWebPush } from "@/lib/firebase";
import { toast } from "@/lib/toast";

type Tab = "password" | "otp";
type OtpStage = "phone" | "code";

const TABS = [
  { value: "password" as const, label: "Password", icon: <LockIcon /> },
  { value: "otp" as const, label: "WhatsApp OTP", icon: <ChatIcon /> },
];

export default function LoginPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("password");
  const [banner, setBanner] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [keep, setKeep] = useState(true); // "Keep me logged in on this computer"

  function triggerShake() {
    setShake(true);
    setTimeout(() => setShake(false), 220);
  }

  async function finishLogin(accessToken: string, refreshToken: string, user?: { id: number; name: string; role: string; username: string }) {
    markSessionOnly(!keep);
    localStorage.setItem("accessToken", accessToken);
    localStorage.setItem("refreshToken", refreshToken);
    let name = user?.name ?? "";
    if (user) {
      localStorage.setItem("role", user.role);
      localStorage.setItem("userName", user.name ?? "");
    } else {
      // decode role from JWT payload
      try {
        const payload = JSON.parse(atob(accessToken.split(".")[1]));
        localStorage.setItem("role", payload.role ?? "");
        localStorage.setItem("userName", payload.username ?? "");
        name = payload.username ?? "";
      } catch { /* ignore */ }
    }
    registerWebPush().catch(() => {});
    sessionStorage.setItem("welcomeBack", name || "");
    router.push("/dashboard");
  }

  return (
    <section className={shake ? "shake" : ""}>
      <AuthHeading title="Log in" subtitle={tab === "password" ? "Use your employee ID or username." : "Use the WhatsApp number HR has on file."} />

      {/* Error banner */}
      {banner && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-3 rounded-[12px] border-2 border-[#FCA5A5] bg-[#FEE2E2] px-4 py-3 text-base font-bold text-[#991B1B]"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <p className="flex-1">{banner}</p>
          <button onClick={() => setBanner(null)} aria-label="Dismiss" className="shrink-0 px-2 text-base">&#x2715;</button>
        </div>
      )}

      {/* Tabs */}
      <TabSwitcher value={tab} onChange={setTab} options={TABS} />

      <div className="mt-6">
        {tab === "password" ? (
          <PasswordForm onError={(m) => { setBanner(m); triggerShake(); }} onSuccess={finishLogin} keep={keep} setKeep={setKeep} />
        ) : (
          <OtpForm onError={(m) => { setBanner(m); triggerShake(); }} onSuccess={finishLogin} keep={keep} setKeep={setKeep} />
        )}
      </div>

      <AuthDivider>New here?</AuthDivider>
      <Link
        href="/signup"
        className={SOFT_LINK}
      >
        New employee? Sign up
      </Link>
    </section>
  );
}

function KeepLoggedIn({ keep, setKeep }: { keep: boolean; setKeep: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 text-base text-ink">
      <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="h-5 w-5 shrink-0 rounded accent-[#C2410C]" />
      Keep me logged in on this computer
    </label>
  );
}

/* ----------- Password tab (2-step: credentials → OTP) ----------- */

function PasswordForm({
  onError,
  onSuccess,
  keep,
  setKeep,
}: {
  keep: boolean;
  setKeep: (v: boolean) => void;
  onError: (msg: string) => void;
  onSuccess: (a: string, r: string, u?: { id: number; name: string; role: string; username: string }) => Promise<void>;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errUser, setErrUser] = useState<string | null>(null);
  const [errPass, setErrPass] = useState<string | null>(null);
  const userRef = useRef<HTMLInputElement>(null);

  useEffect(() => { userRef.current?.focus(); }, []);

  async function submitCredentials(e: React.FormEvent) {
    e.preventDefault();
    setErrUser(null); setErrPass(null);
    const noUser = !username.trim();
    const noPass = !password;
    if (noUser) setErrUser("Enter your employee ID or username");
    if (noPass) setErrPass("Enter your password");
    if (noUser || noPass) return;
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? data?.error ?? "Sign in failed");
      await onSuccess(data.accessToken, data.refreshToken, data.user ?? undefined);
    } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submitCredentials} className="space-y-6" noValidate>
      <div>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <label htmlFor="username" className="text-[16px] font-bold text-ink lg:text-[15px]">Employee ID or username</label>
          <Link href="/forgot-username" className="text-[15px] font-bold text-brand-600 underline underline-offset-2 hover:text-brand">Forgot username?</Link>
        </div>
        <TextField
          id="username"
          ref={userRef}
          autoComplete="username"
          placeholder="e.g. SRJ-1042"
          leftIcon={<UserIcon />}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          disabled={busy}
          error={!!errUser}
        />
        <FieldError>{errUser}</FieldError>
      </div>
      <div>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <label htmlFor="password" className="text-[16px] font-bold text-ink lg:text-[15px]">Password</label>
          <Link href="/forgot-password" className="text-[15px] font-bold text-brand-600 underline underline-offset-2 hover:text-brand">Forgot password?</Link>
        </div>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={busy}
          error={!!errPass}
        />
        <FieldError>{errPass}</FieldError>
      </div>
      <KeepLoggedIn keep={keep} setKeep={setKeep} />
      <AuthButton type="submit" arrow loading={busy} loadingText="Logging in...">
        Log in
      </AuthButton>
    </form>
  );
}

/* ----------- OTP tab ----------- */

function OtpForm({
  onError,
  onSuccess,
  keep,
  setKeep,
}: {
  keep: boolean;
  setKeep: (v: boolean) => void;
  onError: (msg: string) => void;
  onSuccess: (a: string, r: string, u?: { id: number; name: string; role: string; username: string }) => Promise<void>;
}) {
  const [stage, setStage] = useState<OtpStage>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [userId, setUserId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [resend, setResend] = useState(30);
  const [errPhone, setErrPhone] = useState<string | null>(null);
  const [errOtp, setErrOtp] = useState<string | null>(null);

  useEffect(() => {
    if (stage !== "code") return;
    setResend(30);
    const id = setInterval(() => setResend((r) => (r > 0 ? r - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [stage]);

  async function sendOtp() {
    setErrPhone(null);
    if (!/^\d{10}$/.test(phone)) { setErrPhone("Enter a valid 10-digit mobile number"); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? data?.error ?? "Could not send OTP");
      if (typeof data.user_id === "number") setUserId(data.user_id);
      setStage("code");
    } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  }

  async function verify() {
    setErrOtp(null);
    if (!/^\d{6}$/.test(otp)) { setErrOtp("Enter the 6-digit code"); return; }
    setBusy(true);
    try {
      const body: Record<string, unknown> = { otp };
      if (userId != null) body.user_id = userId;
      else body.phone = phone;
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? data?.error ?? "Could not verify OTP");
      const access = data.token ?? data.accessToken;
      const refresh = data.refreshToken ?? data.token;
      await onSuccess(access, refresh, data.user);
    } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  }

  if (stage === "phone") {
    return (
      <div className="space-y-6">
        <div>
          <FieldLabel htmlFor="phone">WhatsApp number</FieldLabel>
          <PhoneInput id="phone" value={phone} onChange={setPhone} placeholder="10-digit mobile number" disabled={busy} error={!!errPhone} />
          <p className="mt-1.5 text-base text-ink-muted">We&apos;ll send a 6-digit OTP on WhatsApp</p>
          <FieldError>{errPhone}</FieldError>
        </div>
        <KeepLoggedIn keep={keep} setKeep={setKeep} />
        <AuthButton onClick={sendOtp} arrow loading={busy} loadingText="Sending OTP...">
          Send OTP
        </AuthButton>
      </div>
    );
  }

  const masked = `+91 ${phone.slice(0, 2)}●●●●● ${phone.slice(-3)}`;
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between text-base">
        <span className="text-ink-muted">OTP sent to {masked}</span>
        <button onClick={() => { setStage("phone"); setOtp(""); }} className="font-bold text-brand-600 underline">
          Change number
        </button>
      </div>
      <OtpInput value={otp} onChange={setOtp} disabled={busy} error={!!errOtp} />
      <FieldError>{errOtp}</FieldError>
      <div className="text-center text-base">
        {resend > 0 ? (
          <span className="text-ink-muted">Resend OTP in {resend}s</span>
        ) : (
          <button onClick={sendOtp} className="font-bold text-brand-600 underline" disabled={busy}>
            Resend OTP
          </button>
        )}
      </div>
      <AuthButton onClick={verify} loading={busy} loadingText="Verifying..." disabled={otp.length !== 6}>
        Verify &amp; Sign In
      </AuthButton>
    </div>
  );
}
