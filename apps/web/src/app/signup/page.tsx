"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SignupSchema } from "@sarthi/shared";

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
    firstName: "",
    lastName: "",
    companyId: 0,
    departmentId: 0,
    subDepartmentId: 0,
    designation: "",
    gender: "male" as "male" | "female" | "other",
    username: "",
    password: "",
    confirmPassword: "",
  });

  useEffect(() => {
    if (step === "form") {
      fetch("/api/masters/companies")
        .then((r) => r.json())
        .then(setCompanies);
    }
  }, [step]);

  useEffect(() => {
    if (form.companyId) {
      fetch(`/api/masters/departments?companyId=${form.companyId}`)
        .then((r) => r.json())
        .then(setDepartments);
    }
  }, [form.companyId]);

  async function sendOtp() {
    setErr(null);
    if (!/^\d{10}$/.test(phone)) {
      setErr("Enter a valid 10-digit phone");
      return;
    }
    setOtpSending(true);
    try {
      const res = await fetch("/api/signup/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      if (!res.ok) throw new Error((await res.json()).message);
      setStep("otp");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setOtpSending(false);
    }
  }

  function confirmOtp() {
    if (!/^\d{6}$/.test(otp)) {
      setErr("Enter the 6-digit OTP");
      return;
    }
    setStep("form");
  }

  async function submit() {
    setErr(null);
    const payload = { ...form, phone, otp };
    const parsed = SignupSchema.safeParse(payload);
    if (!parsed.success) {
      setErr(parsed.error.issues[0].message);
      return;
    }
    const res = await fetch("/api/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    });
    if (!res.ok) {
      setErr((await res.json()).message ?? "Signup failed");
      return;
    }
    alert("Signup submitted. Pending HR approval.");
    router.push("/login");
  }

  const selectedDept = departments.find((d) => d.id === form.departmentId);

  return (
    <main className="mx-auto max-w-md px-6 py-12">
      <h1 className="text-2xl font-bold">Create account</h1>

      {step === "phone" && (
        <div className="mt-6 space-y-4">
          <label className="block text-sm">Mobile number (+91)</label>
          <input
            className="w-full rounded border border-slate-300 px-3 py-2"
            placeholder="10-digit mobile"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
          />
          <button
            onClick={sendOtp}
            disabled={otpSending}
            className="w-full rounded bg-slate-900 py-2 text-white disabled:opacity-50"
          >
            {otpSending ? "Sending OTP…" : "Send OTP"}
          </button>
        </div>
      )}

      {step === "otp" && (
        <div className="mt-6 space-y-4">
          <p className="text-sm text-slate-600">Enter the OTP sent to +91{phone}</p>
          <input
            className="w-full rounded border border-slate-300 px-3 py-2 text-center text-lg tracking-widest"
            placeholder="______"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
          <button
            onClick={confirmOtp}
            className="w-full rounded bg-slate-900 py-2 text-white"
          >
            Verify &amp; continue
          </button>
          <button
            onClick={() => setStep("phone")}
            className="w-full text-sm text-slate-500 underline"
          >
            Change number
          </button>
        </div>
      )}

      {step === "form" && (
        <div className="mt-6 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              placeholder="First name"
              className="rounded border border-slate-300 px-3 py-2"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            />
            <input
              placeholder="Last name"
              className="rounded border border-slate-300 px-3 py-2"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            />
          </div>

          <select
            className="w-full rounded border border-slate-300 px-3 py-2"
            value={form.companyId}
            onChange={(e) =>
              setForm({ ...form, companyId: Number(e.target.value), departmentId: 0, subDepartmentId: 0 })
            }
          >
            <option value={0}>Select company</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <select
            className="w-full rounded border border-slate-300 px-3 py-2"
            value={form.departmentId}
            disabled={!form.companyId}
            onChange={(e) =>
              setForm({ ...form, departmentId: Number(e.target.value), subDepartmentId: 0 })
            }
          >
            <option value={0}>Select department</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          {selectedDept && selectedDept.subDepartments.length > 0 && (
            <select
              className="w-full rounded border border-slate-300 px-3 py-2"
              value={form.subDepartmentId}
              onChange={(e) => setForm({ ...form, subDepartmentId: Number(e.target.value) })}
            >
              <option value={0}>Select sub-department</option>
              {selectedDept.subDepartments.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}

          <input
            placeholder="Designation"
            className="w-full rounded border border-slate-300 px-3 py-2"
            value={form.designation}
            onChange={(e) => setForm({ ...form, designation: e.target.value })}
          />

          <select
            className="w-full rounded border border-slate-300 px-3 py-2"
            value={form.gender}
            onChange={(e) => setForm({ ...form, gender: e.target.value as typeof form.gender })}
          >
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </select>

          <input
            placeholder="Username"
            className="w-full rounded border border-slate-300 px-3 py-2"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
          />
          <input
            type="password"
            placeholder="Password"
            className="w-full rounded border border-slate-300 px-3 py-2"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <input
            type="password"
            placeholder="Confirm password"
            className="w-full rounded border border-slate-300 px-3 py-2"
            value={form.confirmPassword}
            onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
          />

          <button onClick={submit} className="mt-2 w-full rounded bg-slate-900 py-2 text-white">
            Submit
          </button>
        </div>
      )}

      {err && <p className="mt-4 text-sm text-red-600">{err}</p>}
    </main>
  );
}
