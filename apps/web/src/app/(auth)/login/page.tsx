"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TabSwitcher } from "@/components/auth/TabSwitcher";
import { TextField, FieldLabel, FieldError } from "@/components/auth/TextField";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { PhoneInput } from "@/components/auth/PhoneInput";
import { OtpInput } from "@/components/auth/OtpInput";
import { AuthButton } from "@/components/auth/AuthButton";

type Tab = "password" | "otp";
type OtpStage = "phone" | "code";

const TABS = [
  { value: "password" as const, label: "Password" },
  { value: "otp" as const, label: "WhatsApp OTP" },
];

export default function LoginPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("password");
  const [banner, setBanner] = useState<string | null>(null);
  const [shake, setShake] = useState(false);

  function triggerShake() {
    setShake(true);
    setTimeout(() => setShake(false), 220);
  }

  async function finishLogin(accessToken: string, refreshToken: string, user: { id: number; name: string; role: string; username: string }) {
    localStorage.setItem("accessToken", accessToken);
    localStorage.setItem("refreshToken", refreshToken);
    localStorage.setItem("role", user.role);
    localStorage.setItem("userName", user.name ?? "");
    router.push("/dashboard");
  }

  return (
    <section className={shake ? "shake" : ""}>
      {/* Header */}
      <div className="mb-7">
        <h1
          className="text-[30px] font-extrabold leading-tight tracking-tight text-[#111827]"
          style={{ fontFamily: "Manrope, sans-serif" }}
        >
          Sign in
        </h1>
        <p className="mt-1.5 text-[15px] text-[#6b7280]">Sign in to continue to your dashboard.</p>
      </div>

      {/* Error banner */}
      {banner && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-3 rounded-[8px] bg-[#fff1e8] px-4 py-3 text-[13px] text-[#9a3412]"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <p className="flex-1">{banner}</p>
          <button onClick={() => setBanner(null)} aria-label="Dismiss" className="shrink-0 text-[#9a3412]">&#x2715;</button>
        </div>
      )}

      {/* Tabs */}
      <TabSwitcher value={tab} onChange={setTab} options={TABS} />

      <div className="mt-6">
        {tab === "password" ? (
          <PasswordForm onError={(m) => { setBanner(m); triggerShake(); }} onSuccess={finishLogin} />
        ) : (
          <OtpForm onError={(m) => { setBanner(m); triggerShake(); }} onSuccess={finishLogin} />
        )}
      </div>

      {/* Sign-up link */}
      <div className="mt-6 border-t border-[#e5e7eb] pt-5 text-center text-[14px] text-[#6b7280]">
        New to Sarthi?
        <Link href="/signup" className="ml-1 font-bold text-[#111827] hover:text-[#ea580c]">
          Create an account
        </Link>
      </div>
    </section>
  );
}

/* ----------- Password tab (2-step: credentials → OTP) ----------- */

function PasswordForm({
  onError,
  onSuccess,
}: {
  onError: (msg: string) => void;
  onSuccess: (a: string, r: string, u: { id: number; name: string; role: string; username: string }) => Promise<void>;
}) {
  const [stage, setStage] = useState<"credentials" | "otp">("credentials");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [maskedPhone, setMaskedPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [errUser, setErrUser] = useState<string | null>(null);
  const [errPass, setErrPass] = useState<string | null>(null);
  const [errOtp, setErrOtp] = useState<string | null>(null);
  const [resend, setResend] = useState(30);
  const userRef = useRef<HTMLInputElement>(null);

  useEffect(() => { userRef.current?.focus(); }, []);

  useEffect(() => {
    if (stage !== "otp") return;
    setResend(30);
    const id = setInterval(() => setResend((r) => (r > 0 ? r - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [stage]);

  async function submitCredentials(e: React.FormEvent) {
    e.preventDefault();
    setErrUser(null); setErrPass(null);
    if (!username.trim()) { setErrUser("Username is required"); return; }
    if (!password) { setErrPass("Password is required"); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? data?.error ?? "Sign in failed");
      if (data.otpRequired) {
        setMaskedPhone(data.phone ?? "");
        setStage("otp");
      } else {
        await onSuccess(data.accessToken, data.refreshToken, data.user);
      }
    } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  }

  async function verifyOtp() {
    setErrOtp(null);
    if (!/^\d{6}$/.test(otp)) { setErrOtp("Enter the 6-digit OTP"); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, otp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? data?.error ?? "OTP verification failed");
      await onSuccess(data.accessToken, data.refreshToken, data.user);
    } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  }

  async function resendOtp() {
    setBusy(true);
    try {
      await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      setResend(30);
    } catch { /* ignore */ } finally { setBusy(false); }
  }

  if (stage === "otp") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between text-[13px]">
          <span className="text-[#6b7280]">OTP sent to {maskedPhone}</span>
          <button onClick={() => { setStage("credentials"); setOtp(""); }} className="font-semibold text-[#ea580c] hover:underline">
            Back
          </button>
        </div>
        <OtpInput value={otp} onChange={setOtp} disabled={busy} error={!!errOtp} />
        <FieldError>{errOtp}</FieldError>
        <div className="text-center text-[13px]">
          {resend > 0 ? (
            <span className="text-[#6b7280]">Resend in {resend}s</span>
          ) : (
            <button onClick={resendOtp} className="font-semibold text-[#ea580c] hover:underline" disabled={busy}>Resend OTP</button>
          )}
        </div>
        <AuthButton onClick={verifyOtp} loading={busy} loadingText="Verifying..." disabled={otp.length !== 6}>
          Verify &amp; Sign In
        </AuthButton>
      </div>
    );
  }

  return (
    <form onSubmit={submitCredentials} className="space-y-4" noValidate>
      <div>
        <FieldLabel htmlFor="username">Username</FieldLabel>
        <TextField
          id="username"
          ref={userRef}
          autoComplete="username"
          placeholder="Enter your username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          disabled={busy}
          error={!!errUser}
          leftIcon={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          }
        />
        <FieldError>{errUser}</FieldError>
      </div>
      <div>
        <FieldLabel htmlFor="password">Password</FieldLabel>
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
      <div className="flex items-center justify-end pt-1">
        <Link href="/forgot-password" className="text-[13px] font-semibold text-[#ea580c] hover:underline">
          Forgot password?
        </Link>
      </div>
      <AuthButton type="submit" loading={busy} loadingText="Signing in..." disabled={!username.trim() || !password}>
        Sign In
      </AuthButton>
    </form>
  );
}

/* ----------- OTP tab ----------- */

function OtpForm({
  onError,
  onSuccess,
}: {
  onError: (msg: string) => void;
  onSuccess: (a: string, r: string, u: { id: number; name: string; role: string; username: string }) => Promise<void>;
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
      const res = await fetch("/api/mobile/login_otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      }).catch(() => fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      }));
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
      const res = await fetch("/api/mobile/verify_otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).catch(() => fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp }),
      }));
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? data?.error ?? "Could not verify OTP");
      const access = data.token ?? data.accessToken;
      const refresh = data.refreshToken ?? data.token;
      await onSuccess(access, refresh, data.user);
    } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  }

  if (stage === "phone") {
    return (
      <div className="space-y-4">
        <div>
          <FieldLabel htmlFor="phone">WhatsApp Number</FieldLabel>
          <PhoneInput id="phone" value={phone} onChange={setPhone} placeholder="98765 43210" disabled={busy} error={!!errPhone} />
          <p className="mt-1 text-[12px] text-[#6b7280]">We&apos;ll send a 6-digit OTP on WhatsApp</p>
          <FieldError>{errPhone}</FieldError>
        </div>
        <AuthButton onClick={sendOtp} loading={busy} loadingText="Sending OTP..." disabled={phone.length !== 10}>
          Send OTP
        </AuthButton>
      </div>
    );
  }

  const masked = `+91 ${phone.slice(0, 2)}●●●●● ${phone.slice(-3)}`;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-[13px]">
        <span className="text-[#6b7280]">OTP sent to {masked}</span>
        <button onClick={() => { setStage("phone"); setOtp(""); }} className="font-semibold text-[#ea580c] hover:underline">
          Change number
        </button>
      </div>
      <OtpInput value={otp} onChange={setOtp} disabled={busy} error={!!errOtp} />
      <FieldError>{errOtp}</FieldError>
      <div className="text-center text-[13px]">
        {resend > 0 ? (
          <span className="text-[#6b7280]">Resend OTP in {resend}s</span>
        ) : (
          <button onClick={sendOtp} className="font-semibold text-[#ea580c] hover:underline" disabled={busy}>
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
