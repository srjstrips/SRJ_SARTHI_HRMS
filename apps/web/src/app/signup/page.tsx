"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { SignupSchema } from "@sarthi/shared";
import { Button, Input, Select, Field } from "@/components/ui";

type Company = { id: number; name: string };
type Department = { id: number; name: string; subDepartments: { id: number; name: string }[] };

export default function SignupPage() {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "otp" | "form">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [companies, setCompanies] = useState<Company[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [form, setForm] = useState({
    firstName: "", lastName: "", companyId: 0, departmentId: 0, subDepartmentId: 0,
    designation: "", gender: "male" as "male" | "female" | "other",
    username: "", password: "", confirmPassword: "",
  });

  useEffect(() => {
    if (step === "form") fetch("/api/masters/companies").then((r) => r.json()).then(setCompanies);
  }, [step]);
  useEffect(() => {
    if (form.companyId) {
      fetch(`/api/masters/departments?companyId=${form.companyId}`).then((r) => r.json()).then(setDepartments);
    }
  }, [form.companyId]);

  async function sendOtp() {
    setErr(null);
    if (!/^\d{10}$/.test(phone)) return setErr("Enter a valid 10-digit phone");
    setOtpSending(true);
    try {
      const res = await fetch("/api/signup/otp/send", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      if (!res.ok) throw new Error((await res.json()).message);
      setStep("otp");
    } catch (e) { setErr((e as Error).message); } finally { setOtpSending(false); }
  }

  function confirmOtp() {
    if (!/^\d{6}$/.test(otp)) return setErr("Enter the 6-digit OTP");
    setStep("form");
  }

  async function submit() {
    setErr(null);
    const payload = { ...form, phone, otp };
    const parsed = SignupSchema.safeParse(payload);
    if (!parsed.success) return setErr(parsed.error.issues[0].message);
    const res = await fetch("/api/signup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    });
    if (!res.ok) return setErr((await res.json()).message ?? "Signup failed");
    alert("Signup submitted. Pending HR approval.");
    router.push("/login");
  }

  const selectedDept = departments.find((d) => d.id === form.departmentId);

  return (
    <main className="grid min-h-screen place-items-center bg-sidebar px-6 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <div className="flex items-end gap-1">
            <span className="font-display text-[26px] font-bold tracking-tight text-ink">SARTHI</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="mb-0.5 text-brand">
              <path d="M12 2l1.5 6 6 1.5-6 1.5L12 17l-1.5-6-6-1.5 6-1.5z" fill="currentColor" />
            </svg>
          </div>
        </div>

        <div className="rounded-card border border-line bg-card p-6">
          <h1 className="font-display text-[22px] font-semibold text-ink">Create account</h1>
          <p className="mt-1 text-[13px] text-ink-secondary">Verify your mobile and complete the form</p>

          {step === "phone" && (
            <div className="mt-6 space-y-4">
              <Field label="Mobile number (+91)">
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="10-digit mobile"
                />
              </Field>
              <Button onClick={sendOtp} disabled={otpSending} className="w-full">
                {otpSending ? "Sending OTP…" : "Send OTP"}
              </Button>
            </div>
          )}

          {step === "otp" && (
            <div className="mt-6 space-y-4">
              <p className="text-[13px] text-ink-secondary">Enter the OTP sent to +91 {phone}</p>
              <Input
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="______"
                className="text-center text-lg tracking-widest"
              />
              <Button onClick={confirmOtp} className="w-full">Verify &amp; continue</Button>
              <button onClick={() => setStep("phone")} className="w-full text-[13px] text-ink-muted underline">
                Change number
              </button>
            </div>
          )}

          {step === "form" && (
            <div className="mt-6 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Input placeholder="First name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
                <Input placeholder="Last name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
              </div>
              <Select value={form.companyId} onChange={(e) => setForm({ ...form, companyId: Number(e.target.value), departmentId: 0, subDepartmentId: 0 })}>
                <option value={0}>Select company</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Select value={form.departmentId} disabled={!form.companyId} onChange={(e) => setForm({ ...form, departmentId: Number(e.target.value), subDepartmentId: 0 })}>
                <option value={0}>Select department</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
              {selectedDept && selectedDept.subDepartments.length > 0 && (
                <Select value={form.subDepartmentId} onChange={(e) => setForm({ ...form, subDepartmentId: Number(e.target.value) })}>
                  <option value={0}>Select sub-department</option>
                  {selectedDept.subDepartments.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              )}
              <Input placeholder="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
              <Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as typeof form.gender })}>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </Select>
              <Input placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              <Input type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <Input type="password" placeholder="Confirm password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} />
              <Button onClick={submit} className="w-full mt-2">Submit</Button>
            </div>
          )}

          {err && <p className="mt-4 text-[13px] text-danger">{err}</p>}

          <p className="mt-6 text-center text-[13px] text-ink-secondary">
            Already have an account?{" "}
            <Link href="/login" className="text-brand hover:text-brand-hover">Sign in</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
