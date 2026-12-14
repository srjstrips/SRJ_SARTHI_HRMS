"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { StepProgress } from "@/components/auth/StepProgress";
import { TextField, FieldLabel, FieldError } from "@/components/auth/TextField";
import { PasswordInput, StrengthMeter, passwordStrength } from "@/components/auth/PasswordInput";
import { PhoneInput } from "@/components/auth/PhoneInput";
import { OtpInput } from "@/components/auth/OtpInput";
import { AuthButton } from "@/components/auth/AuthButton";

const STEPS = ["Personal", "Work", "Verify"] as const;

type Company = { id: number; name: string; logo_url?: string | null };
type Department = { id: number; name: string };

type Form = {
  // Step 1
  firstName: string;
  lastName: string;
  gender: "male" | "female" | "other" | "";
  phone: string;
  // Step 2
  companyId: number | 0;
  departmentId: number | 0;
  designation: string;
  hodName: string;
  username: string;
  password: string;
  confirmPassword: string;
  // Step 3
  otp: string;
};

export default function SignupPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [form, setForm] = useState<Form>({
    firstName: "", lastName: "", gender: "", phone: "",
    companyId: 0, departmentId: 0, designation: "", hodName: "",
    username: "", password: "", confirmPassword: "", otp: "",
  });

  function update<K extends keyof Form>(k: K, v: Form[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function triggerShake() {
    setShake(true);
    setTimeout(() => setShake(false), 220);
  }

  function onError(msg: string) {
    setBanner(msg);
    triggerShake();
  }

  if (done) return <SuccessView />;

  return (
    <section className={shake ? "shake" : ""}>
      {/* Back + progress */}
      <div className="mb-6 flex items-center gap-3">
        <Link href="/login" aria-label="Back" className="grid h-9 w-9 place-items-center rounded-[10px] border border-[var(--border)] bg-white text-ink hover:bg-surface">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
        </Link>
        <div className="flex-1">
          <StepProgress steps={STEPS} current={step} />
        </div>
      </div>

      {/* Header */}
      <div>
        <h1 className="font-display text-[28px] font-bold leading-tight text-ink">Create your account</h1>
        <p className="mt-1 text-[15px] text-ink-muted">Takes less than a minute. HR will approve shortly.</p>
      </div>

      {/* Banner */}
      {banner && (
        <div role="alert" className="mt-6 flex items-start gap-3 rounded-[10px] border-l-4 border-danger bg-[#FEE2E2] px-4 py-3 text-[14px] text-[#991B1B]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <p className="flex-1">{banner}</p>
          <button onClick={() => setBanner(null)} aria-label="Dismiss" className="shrink-0 text-[#991B1B]">✕</button>
        </div>
      )}

      <div className="mt-8">
        {step === 0 && (
          <Step1
            form={form}
            update={update}
            onNext={() => setStep(1)}
            onError={onError}
          />
        )}
        {step === 1 && (
          <Step2
            form={form}
            update={update}
            onBack={() => setStep(0)}
            onNext={async () => {
              // Fire-and-forget OTP send; user can still resend on step 3.
              try {
                await fetch("/api/signup/otp/send", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ phone: form.phone }),
                });
              } catch { /* ignore, step 3 shows resend */ }
              setStep(2);
            }}
            onError={onError}
          />
        )}
        {step === 2 && (
          <Step3
            form={form}
            update={update}
            onBack={() => setStep(1)}
            onSubmit={async () => {
              try {
                const res = await fetch("/api/signup", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    firstName: form.firstName,
                    lastName: form.lastName,
                    phone: form.phone,
                    companyId: form.companyId,
                    departmentId: form.departmentId,
                    designation: form.designation,
                    gender: form.gender,
                    username: form.username,
                    password: form.password,
                    confirmPassword: form.confirmPassword,
                    otp: form.otp,
                  }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data?.message ?? data?.error ?? "Could not create account");
                setDone(true);
              } catch (e) {
                onError((e as Error).message);
              }
            }}
            onError={onError}
          />
        )}
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------- */
/* Step 1 — Personal */

function Step1({
  form, update, onNext, onError,
}: {
  form: Form;
  update: <K extends keyof Form>(k: K, v: Form[K]) => void;
  onNext: () => void;
  onError: (msg: string) => void;
}) {
  const [errs, setErrs] = useState<Partial<Record<keyof Form, string>>>({});
  const firstRef = useRef<HTMLInputElement>(null);
  useEffect(() => { firstRef.current?.focus(); }, []);

  function validate(): boolean {
    const e: Partial<Record<keyof Form, string>> = {};
    if (!form.firstName.trim()) e.firstName = "First name is required";
    if (!form.lastName.trim()) e.lastName = "Last name is required";
    if (!form.gender) e.gender = "Select gender";
    if (!/^\d{10}$/.test(form.phone)) e.phone = "Enter a valid 10-digit mobile number";
    setErrs(e);
    return Object.keys(e).length === 0;
  }

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validate()) { onError("Please fix the highlighted fields"); return; }
    onNext();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="firstName">First Name *</FieldLabel>
          <TextField id="firstName" ref={firstRef} placeholder="Rahul" value={form.firstName} onChange={(e) => update("firstName", e.target.value)} error={!!errs.firstName} />
          <FieldError>{errs.firstName}</FieldError>
        </div>
        <div>
          <FieldLabel htmlFor="lastName">Last Name *</FieldLabel>
          <TextField id="lastName" placeholder="Sharma" value={form.lastName} onChange={(e) => update("lastName", e.target.value)} error={!!errs.lastName} />
          <FieldError>{errs.lastName}</FieldError>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="gender">Gender *</FieldLabel>
          <div
            className={`flex h-11 overflow-hidden rounded-[10px] bg-surface border-[1.5px] ${errs.gender ? "border-danger" : "border-[var(--border)]"} focus-within:border-brand-500 focus-within:shadow-[0_0_0_3px_rgba(255,135,3,0.15)]`}
          >
            <select
              id="gender"
              value={form.gender}
              onChange={(e) => update("gender", e.target.value as Form["gender"])}
              className="w-full appearance-none bg-transparent px-3 text-[14px] text-ink outline-none"
            >
              <option value="">Select</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>
          <FieldError>{errs.gender}</FieldError>
        </div>
        <div>
          <FieldLabel htmlFor="phone">Phone *</FieldLabel>
          <PhoneInput id="phone" value={form.phone} onChange={(v) => update("phone", v)} placeholder="98765 43210" error={!!errs.phone} />
          <FieldError>{errs.phone}</FieldError>
        </div>
      </div>

      <p className="flex items-center gap-2 text-[12px] text-ink-muted">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4M12 8h.01" />
        </svg>
        WhatsApp OTP will be sent to this number for verification
      </p>

      <div className="flex justify-end pt-2">
        <AuthButton type="submit" className="sm:max-w-[200px]">Continue</AuthButton>
      </div>
    </form>
  );
}

/* --------------------------------------------------------------------- */
/* Step 2 — Work */

function Step2({
  form, update, onBack, onNext, onError,
}: {
  form: Form;
  update: <K extends keyof Form>(k: K, v: Form[K]) => void;
  onBack: () => void;
  onNext: () => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [errs, setErrs] = useState<Partial<Record<keyof Form, string>>>({});
  const [busy, setBusy] = useState(false);
  const firstRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
    fetch("/api/masters/companies")
      .then((r) => r.ok ? r.json() : [])
      .then((rows) => setCompanies(Array.isArray(rows) ? rows : rows?.companies ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!form.companyId) { setDepartments([]); return; }
    fetch(`/api/masters/departments?companyId=${form.companyId}`)
      .then((r) => r.ok ? r.json() : [])
      .then((rows: any) => {
        const list: Department[] = Array.isArray(rows) ? rows : rows?.departments ?? [];
        setDepartments(list);
      })
      .catch(() => {});
  }, [form.companyId]);

  useEffect(() => {
    if (!form.departmentId) { update("hodName", ""); return; }
    fetch(`/api/masters/sub-departments/${form.departmentId}/hod`)
      .then((r) => r.ok ? r.json() : null)
      .then((d: any) => {
        const name = Array.isArray(d) ? d[0]?.name : d?.hod_name;
        if (name) update("hodName", name);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.departmentId]);

  function validate(): boolean {
    const e: Partial<Record<keyof Form, string>> = {};
    if (!form.companyId) e.companyId = "Select a company";
    if (!form.departmentId) e.departmentId = "Select a department";
    if (!form.designation.trim()) e.designation = "Designation is required";
    if (!form.username.trim() || form.username.length < 3) e.username = "Username must be at least 3 characters";
    if (form.password.length < 6) e.password = "Password must be at least 6 characters";
    if (form.confirmPassword !== form.password) e.confirmPassword = "Passwords do not match";
    setErrs(e);
    return Object.keys(e).length === 0;
  }

  async function next(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validate()) { onError("Please fix the highlighted fields"); return; }
    setBusy(true);
    try { await onNext(); } finally { setBusy(false); }
  }

  const strength = passwordStrength(form.password);

  return (
    <form onSubmit={next} noValidate className="space-y-4">
      <div>
        <FieldLabel htmlFor="companyId">Company *</FieldLabel>
        <div className={`flex h-11 overflow-hidden rounded-[10px] bg-surface border-[1.5px] ${errs.companyId ? "border-danger" : "border-[var(--border)]"} focus-within:border-brand-500 focus-within:shadow-[0_0_0_3px_rgba(255,135,3,0.15)]`}>
          <select
            id="companyId"
            ref={firstRef}
            value={form.companyId}
            onChange={(e) => { update("companyId", Number(e.target.value) as Form["companyId"]); update("departmentId", 0); }}
            className="w-full appearance-none bg-transparent px-3 text-[14px] text-ink outline-none"
          >
            <option value={0}>Select company</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <FieldError>{errs.companyId}</FieldError>
      </div>

      <div>
        <FieldLabel htmlFor="departmentId">Department *</FieldLabel>
        <div className={`flex h-11 overflow-hidden rounded-[10px] bg-surface border-[1.5px] ${errs.departmentId ? "border-danger" : "border-[var(--border)]"} focus-within:border-brand-500 focus-within:shadow-[0_0_0_3px_rgba(255,135,3,0.15)] ${!form.companyId ? "opacity-60" : ""}`}>
          <select
            id="departmentId"
            disabled={!form.companyId}
            value={form.departmentId}
            onChange={(e) => update("departmentId", Number(e.target.value) as Form["departmentId"])}
            className="w-full appearance-none bg-transparent px-3 text-[14px] text-ink outline-none disabled:cursor-not-allowed"
          >
            <option value={0}>{form.companyId ? "Select department" : "Select company first"}</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <FieldError>{errs.departmentId}</FieldError>
      </div>

      <div>
        <FieldLabel htmlFor="designation">Designation *</FieldLabel>
        <TextField id="designation" placeholder="Operator / Accountant / HR Executive" value={form.designation} onChange={(e) => update("designation", e.target.value)} error={!!errs.designation} />
        <FieldError>{errs.designation}</FieldError>
      </div>

      <div>
        <FieldLabel htmlFor="hodName">HOD Name</FieldLabel>
        <TextField
          id="hodName"
          readOnly
          placeholder="Will be assigned based on department"
          value={form.hodName}
          onChange={() => {}}
          rightSlot={
            <span className="pr-3 text-ink-muted">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </span>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="username">Username *</FieldLabel>
          <TextField id="username" placeholder="rahul.sharma" value={form.username} onChange={(e) => update("username", e.target.value)} error={!!errs.username} />
          <p className="mt-1 text-[12px] text-ink-muted">This will be your login ID (cannot be changed later)</p>
          <FieldError>{errs.username}</FieldError>
        </div>
        <div>
          <FieldLabel htmlFor="password">Password *</FieldLabel>
          <PasswordInput id="password" placeholder="Choose a strong password" value={form.password} onChange={(e) => update("password", e.target.value)} error={!!errs.password} />
          <StrengthMeter value={strength} />
          <FieldError>{errs.password}</FieldError>
        </div>
      </div>

      <div>
        <FieldLabel htmlFor="confirmPassword">Confirm Password *</FieldLabel>
        <PasswordInput id="confirmPassword" placeholder="Re-type password" value={form.confirmPassword} onChange={(e) => update("confirmPassword", e.target.value)} error={!!errs.confirmPassword} />
        <FieldError>{errs.confirmPassword}</FieldError>
      </div>

      <div className="flex items-center justify-between pt-2">
        <button type="button" onClick={onBack} className="text-[14px] font-medium text-ink-secondary hover:text-ink">
          ← Back
        </button>
        <AuthButton type="submit" loading={busy} loadingText="Sending OTP..." className="sm:max-w-[200px]">
          Continue
        </AuthButton>
      </div>
    </form>
  );
}

/* --------------------------------------------------------------------- */
/* Step 3 — Verify */

function Step3({
  form, update, onBack, onSubmit, onError,
}: {
  form: Form;
  update: <K extends keyof Form>(k: K, v: Form[K]) => void;
  onBack: () => void;
  onSubmit: () => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [resend, setResend] = useState(30);
  const [resending, setResending] = useState(false);
  const [errOtp, setErrOtp] = useState<string | null>(null);

  useEffect(() => {
    setResend(30);
    const id = setInterval(() => setResend((r) => (r > 0 ? r - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, []);

  async function resendOtp() {
    setResending(true);
    try {
      const res = await fetch("/api/signup/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: form.phone }),
      });
      if (!res.ok) throw new Error((await res.json()).message ?? "Could not resend");
      setResend(30);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setResending(false);
    }
  }

  async function submit() {
    setErrOtp(null);
    if (!/^\d{6}$/.test(form.otp)) { setErrOtp("Enter the 6-digit code"); return; }
    setBusy(true);
    try { await onSubmit(); } finally { setBusy(false); }
  }

  const masked = `+91 ${form.phone.slice(0, 2)}●●●●● ${form.phone.slice(-3)}`;

  return (
    <div className="flex flex-col items-center text-center">
      <div className="grid h-24 w-24 place-items-center rounded-full bg-brand-50 text-success">
        {/* WhatsApp glyph */}
        <svg width="42" height="42" viewBox="0 0 24 24" fill="currentColor">
          <path d="M20.52 3.48A11.89 11.89 0 0 0 12.06 0C5.54 0 .24 5.3.24 11.82c0 2.08.54 4.11 1.58 5.9L0 24l6.44-1.69a11.82 11.82 0 0 0 5.62 1.43h.01c6.52 0 11.82-5.3 11.82-11.82 0-3.16-1.23-6.13-3.37-8.44zM12.07 21.6h-.01a9.78 9.78 0 0 1-4.99-1.37l-.36-.21-3.82 1 1.02-3.72-.23-.38a9.76 9.76 0 0 1-1.5-5.21c0-5.42 4.41-9.83 9.83-9.83 2.63 0 5.09 1.02 6.95 2.88a9.76 9.76 0 0 1 2.88 6.95c0 5.42-4.41 9.83-9.77 9.83z" />
        </svg>
      </div>

      <h2 className="mt-5 font-display text-[24px] font-bold text-ink">Verify your WhatsApp</h2>
      <p className="mt-1 text-[15px] text-ink-muted">
        We sent a 6-digit code to {masked}{" "}
        <button type="button" onClick={onBack} className="font-medium text-brand-500 hover:underline">
          Change
        </button>
      </p>

      <div className="mt-8 w-full">
        <OtpInput value={form.otp} onChange={(v) => update("otp", v)} disabled={busy} error={!!errOtp} />
        {errOtp && <p className="mt-2 text-[12px] text-danger">{errOtp}</p>}
      </div>

      <div className="mt-5 text-[13px]">
        {resend > 0 ? (
          <span className="text-ink-muted">Resend OTP in 0:{resend.toString().padStart(2, "0")}</span>
        ) : (
          <button onClick={resendOtp} disabled={resending} className="font-medium text-brand-500 hover:underline disabled:opacity-60">
            Didn&apos;t get it? Resend OTP
          </button>
        )}
      </div>

      <div className="mt-8 w-full max-w-[320px]">
        <AuthButton onClick={submit} loading={busy} loadingText="Creating account..." disabled={form.otp.length !== 6}>
          Create Account
        </AuthButton>
      </div>

      <button type="button" onClick={onBack} className="mt-6 text-[14px] font-medium text-ink-secondary hover:text-ink">
        ← Back
      </button>
    </div>
  );
}

/* --------------------------------------------------------------------- */
/* Success */

function SuccessView() {
  return (
    <section className="flex flex-col items-center text-center">
      <div className="grid h-20 w-20 place-items-center rounded-full bg-success/10 text-success">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
      <h2 className="mt-5 font-display text-[26px] font-bold text-ink">Account created!</h2>
      <p className="mt-2 max-w-sm text-[15px] text-ink-muted">
        Your account is pending HR approval. You&apos;ll get a WhatsApp message once approved. This usually takes a few hours.
      </p>
      <div className="mt-8 w-full max-w-[320px]">
        <Link href="/login" className="block">
          <AuthButton>Back to Login</AuthButton>
        </Link>
      </div>
    </section>
  );
}
