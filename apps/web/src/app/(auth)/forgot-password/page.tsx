"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PhoneInput } from "@/components/auth/PhoneInput";
import { OtpInput } from "@/components/auth/OtpInput";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { AuthButton } from "@/components/auth/AuthButton";
import { FieldLabel, FieldError, AuthDivider } from "@/components/auth/TextField";

type Stage = "phone" | "otp" | "password" | "done";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [resend, setResend] = useState(0);

  function startResendTimer() {
    setResend(30);
    const id = setInterval(() => setResend((r) => { if (r <= 1) { clearInterval(id); return 0; } return r - 1; }), 1000);
  }

  async function sendOtp() {
    setBanner(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot-password/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? "Failed to send OTP");
      setStage("otp");
      startResendTimer();
    } catch (e) { setBanner((e as Error).message); } finally { setBusy(false); }
  }

  async function resetPassword() {
    setBanner(null);
    if (newPassword !== confirmPassword) { setBanner("Passwords do not match"); return; }
    if (newPassword.length < 6) { setBanner("Password must be at least 6 characters"); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot-password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message ?? "Reset failed");
      setStage("done");
    } catch (e) { setBanner((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-[2rem] font-bold leading-tight tracking-tight text-ink sm:text-[2.5rem]">Reset password</h1>
        <p className="mt-2 text-[1.125rem] text-ink-secondary">
          {stage === "phone" && "Enter your registered WhatsApp number"}
          {stage === "otp" && "Enter the OTP sent to your WhatsApp"}
          {stage === "password" && "Set your new password"}
          {stage === "done" && "Password reset successfully"}
        </p>
      </div>

      {banner && (
        <div role="alert" className="flex items-start gap-3 rounded-[10px] border-l-4 border-danger bg-[#FEE2E2] px-4 py-3 text-base text-[#991B1B]">
          <p className="flex-1">{banner}</p>
          <button onClick={() => setBanner(null)} className="shrink-0 text-[#991B1B]">✕</button>
        </div>
      )}

      {stage === "phone" && (
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="phone">WhatsApp Number</FieldLabel>
            <PhoneInput id="phone" value={phone} onChange={setPhone} placeholder="98765 43210" disabled={busy} />
          </div>
          <AuthButton onClick={sendOtp} loading={busy} loadingText="Sending OTP..." disabled={phone.length !== 10}>
            Send OTP
          </AuthButton>
        </div>
      )}

      {stage === "otp" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-base">
            <span className="text-ink-muted">OTP sent to +91 {phone.slice(0,2)}●●●●● {phone.slice(-3)}</span>
            <button onClick={() => setStage("phone")} className="font-medium text-brand-500 hover:underline">Change</button>
          </div>
          <OtpInput value={otp} onChange={setOtp} disabled={busy} />
          <div className="text-center text-base">
            {resend > 0 ? (
              <span className="text-ink-muted">Resend in {resend}s</span>
            ) : (
              <button onClick={sendOtp} className="font-medium text-brand-500 hover:underline" disabled={busy}>Resend OTP</button>
            )}
          </div>
          <AuthButton onClick={() => { if (otp.length === 6) setStage("password"); }} loading={busy} disabled={otp.length !== 6}>
            Verify OTP
          </AuthButton>
        </div>
      )}

      {stage === "password" && (
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="newPassword">New Password</FieldLabel>
            <PasswordInput id="newPassword" placeholder="Min. 6 characters" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} disabled={busy} />
          </div>
          <div>
            <FieldLabel htmlFor="confirmPassword">Confirm Password</FieldLabel>
            <PasswordInput id="confirmPassword" placeholder="Re-enter password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} disabled={busy} />
            {confirmPassword && newPassword !== confirmPassword && <FieldError>Passwords do not match</FieldError>}
          </div>
          <AuthButton onClick={resetPassword} loading={busy} loadingText="Resetting..." disabled={!newPassword || newPassword !== confirmPassword}>
            Reset Password
          </AuthButton>
        </div>
      )}

      {stage === "done" && (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#D1FAE5] text-[#065F46]">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6L9 17l-5-5" />
            </svg>
          </div>
          <p className="text-base font-medium text-ink">Password reset successfully!</p>
          <AuthButton onClick={() => router.push("/login")}>Sign In</AuthButton>
        </div>
      )}

      <div>
        <AuthDivider>Remember your password?</AuthDivider>
        <Link
          href="/login"
          className="flex min-h-[56px] w-full items-center justify-center rounded-[14px] border-[1.5px] border-[#FED7AA] bg-[#FFF8F1] text-[1.125rem] font-bold text-brand-600 hover:bg-[#FFEFE0]"
        >
          Log in
        </Link>
      </div>
    </section>
  );
}
