"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiJson } from "@/lib/api";

interface EmployeeDetail {
  id: number;
  username: string;
  name: string;
  email: string | null;
  role: string;
  status: string;
  designation: string | null;
  profilePicture: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  department?: { id: number; name: string } | null;
  subDepartment?: { id: number; name: string } | null;
  profile?: {
    firstName: string;
    lastName: string;
    contactNumber: string | null;
    employeeId: string | null;
    doj: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
  } | null;
  companyMap?: { company: { id: number; name: string } }[];
  hodOfSubDepartments?: { subDepartment: { id: number; name: string } }[];
}

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin",
  director: "Director",
  hr: "HR",
  hod: "HOD",
  sub_hod: "Sub HOD",
  employee: "Employee",
};

export default function EmployeeProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [emp, setEmp] = useState<EmployeeDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiJson<EmployeeDetail>(`/users/${id}`)
      .then(setEmp)
      .catch(() => router.push("/employees"))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="p-8 text-center text-ink-muted">Loading…</div>;
  if (!emp) return null;

  const company = emp.companyMap?.[0]?.company;

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      {/* Back */}
      <button onClick={() => router.push("/employees")} className="text-sm text-brand-500 hover:underline">
        ← Back to Employees
      </button>

      {/* Header card */}
      <div className="rounded-card border border-line bg-card p-6 flex gap-5 items-start">
        <div className="flex-shrink-0 w-16 h-16 rounded-full bg-brand-100 flex items-center justify-center text-2xl font-bold text-brand-600">
          {emp.name.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-semibold text-ink">{emp.name}</h1>
          <p className="text-sm text-ink-secondary">@{emp.username}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded-full bg-brand-50 px-3 py-0.5 text-xs font-medium text-brand-700">
              {ROLE_LABEL[emp.role] ?? emp.role}
            </span>
            <span className={`rounded-full px-3 py-0.5 text-xs font-medium capitalize ${
              emp.status === "active" ? "bg-green-50 text-green-700"
              : emp.status === "pending" ? "bg-yellow-50 text-yellow-700"
              : "bg-red-50 text-red-600"
            }`}>
              {emp.status}
            </span>
            {emp.designation && (
              <span className="rounded-full bg-surface px-3 py-0.5 text-xs text-ink-secondary border border-line">
                {emp.designation}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Info grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Company */}
        <InfoCard title="Company">
          {company ? (
            <InfoRow label="Company Name" value={company.name} highlight />
          ) : (
            <p className="text-sm text-ink-muted">Not assigned to any company</p>
          )}
        </InfoCard>

        {/* Department */}
        <InfoCard title="Department">
          <InfoRow label="Department" value={emp.department?.name} />
          <InfoRow label="Sub-Department" value={emp.subDepartment?.name} />
          {emp.role === "hod" && emp.hodOfSubDepartments && emp.hodOfSubDepartments.length > 0 && (
            <div className="mt-2">
              <p className="text-xs font-medium text-ink-secondary mb-1">HOD of Sub-Departments:</p>
              <div className="flex flex-wrap gap-1">
                {emp.hodOfSubDepartments.map((h) => (
                  <span key={h.subDepartment.id} className="rounded bg-orange-50 border border-orange-200 px-2 py-0.5 text-xs text-orange-700">
                    {h.subDepartment.name}
                  </span>
                ))}
              </div>
            </div>
          )}
          {emp.role === "hr" && company && (
            <div className="mt-2">
              <span className="rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-xs text-blue-700">
                HR of {company.name}
              </span>
            </div>
          )}
        </InfoCard>

        {/* Contact */}
        <InfoCard title="Contact Info">
          <InfoRow label="Email" value={emp.email} />
          <InfoRow label="Phone" value={emp.profile?.contactNumber} />
          <InfoRow label="Employee ID" value={emp.profile?.employeeId} />
        </InfoCard>

        {/* Employment */}
        <InfoCard title="Employment">
          <InfoRow label="Date of Joining" value={emp.profile?.doj ? new Date(emp.profile.doj).toLocaleDateString("en-IN") : undefined} />
          <InfoRow label="Created At" value={new Date(emp.createdAt).toLocaleDateString("en-IN")} />
          <InfoRow label="Last Login" value={emp.lastLoginAt ? new Date(emp.lastLoginAt).toLocaleString("en-IN") : undefined} />
        </InfoCard>
      </div>
    </div>
  );
}

function InfoCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-card border border-line bg-card p-4">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</h2>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function InfoRow({ label, value, highlight }: { label: string; value?: string | null; highlight?: boolean }) {
  return (
    <div className="flex justify-between gap-2 text-sm">
      <span className="text-ink-secondary shrink-0">{label}</span>
      <span className={`text-right font-medium ${highlight ? "text-brand-600" : "text-ink"}`}>
        {value || "—"}
      </span>
    </div>
  );
}
