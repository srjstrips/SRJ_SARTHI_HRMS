"use client";
import { useState } from "react";
import Link from "next/link";
import { PhoneInput } from "@/components/auth/PhoneInput";
import { OtpInput } from "@/components/auth/OtpInput";
import { AuthButton } from "@/components/auth/AuthButton";
import { FieldLabel, AuthDivider, SOFT_LINK } from "@/components/auth/TextField";

type Stage = "phone" | "otp" | "done";
type Account = { username: string; name: string };

export default function ForgotUsernamePage() {
  const [stage, setStage] = useState<Stage>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [resend, setResend] = useState(0);
  const [accounts, setAccounts] = useState<Account[]>([]);

  function startResendTimer() {
    setResend(30);
    const id = setInterval(() => setResend((r) => { if (r <= 1) { clearInterval(id); return 0; } return r - 1; }), 1000);
  }

  async function post(path: string, body: unknown) {
    const res = await fetch(`/api/auth/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message ?? "Something went wrong");
    return data;
  }

  async function sendOtp() {
    setBanner(null); setBusy(true);
    try { await post("forgot-username/send", { phone }); setOtp(""); setStage("otp"); startResendTimer(); }
    catch (e) { setBanner((e as Error).message); } finally { setBusy(false); }
  }

  async function verify() {
    setBanner(null); setBusy(true);
    try {
      const data = await post("forgot-username/verify", { phone, otp });
      setAccounts(data.usernames ?? []);
      setStage("done");
    } catch (e) { setBanner((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-[28px] font-bold leading-[34px] tracking-tight text-ink">Forgot username</h1>
        <p className="mt-1.5 text-base text-ink-secondary">
          {stage === "phone" && "Enter your registered WhatsApp number."}
          {stage === "otp" && "Enter the OTP sent to your WhatsApp."}
          {stage === "done" && "Here is the username on this number."}
        </p>
      </div>

      {banner && (
        <div role="alert" className="flex items-start gap-3 rounded-[10px] border-l-4 border-danger bg-[#FEE2E2] px-4 py-3 text-base text-[#991B1B]">
          <p className="flex-1">{banner}</p>
          <button onClick={() => setBanner(null)} className="shrink-0 text-[#991B1B]" aria-label="Dismiss">✕</button>
        </div>
      )}

      {stage === "phone" && (
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="phone">WhatsApp number</FieldLabel>
            <PhoneInput id="phone" value={phone} onChange={setPhone} placeholder="10-digit mobile number" disabled={busy} />
          </div>
          <AuthButton onClick={sendOtp} arrow loading={busy} loadingText="Sending OTP..." disabled={phone.length !== 10}>
            Send OTP
          </AuthButton>
        </div>
      )}

      {stage === "otp" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-base">
            <span className="text-ink-muted">OTP sent to +91 {phone.slice(0, 2)}●●●●● {phone.slice(-3)}</span>
            <button onClick={() => setStage("phone")} className="font-semibold text-brand-600 hover:underline">Change</button>
          </div>
          <OtpInput value={otp} onChange={setOtp} disabled={busy} />
          <div className="text-center text-base">
            {resend > 0 ? (
              <span className="text-ink-muted">Resend in {resend}s</span>
            ) : (
              <button onClick={sendOtp} className="font-semibold text-brand-600 hover:underline" disabled={busy}>Resend OTP</button>
            )}
          </div>
          <AuthButton onClick={verify} arrow loading={busy} loadingText="Checking..." disabled={otp.length !== 6}>
            Show my username
          </AuthButton>
        </div>
      )}

      {stage === "done" && (
        <div className="space-y-4">
          {accounts.length === 0 ? (
            <p className="text-base text-ink-secondary">No active account was found on this number. Please contact HR.</p>
          ) : (
            <ul className="space-y-2">
              {accounts.map((a) => (
                <li key={a.username} className="rounded-[12px] border-[1.5px] border-[#E0D8CE] bg-[#FBF8F3] px-4 py-3">
                  <span className="block text-sm text-ink-muted">{a.name}</span>
                  <span className="block select-all text-[1.25rem] font-bold text-ink">{a.username}</span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/login" className="flex h-12 w-full items-center justify-center rounded-[12px] bg-brand text-[16px] font-bold text-white hover:bg-brand-600">
            Go to log in
          </Link>
          <p className="text-center text-base text-ink-muted">
            Forgot the password too? <Link href="/forgot-password" className="font-semibold text-brand-600 hover:underline">Reset password</Link>
          </p>
        </div>
      )}

      {stage !== "done" && (
        <div>
          <AuthDivider>Remember your username?</AuthDivider>
          <Link href="/login" className={SOFT_LINK}>Log in</Link>
        </div>
      )}
    </section>
  );
}
