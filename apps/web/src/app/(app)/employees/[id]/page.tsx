"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiJson } from "@/lib/api";
import { toast } from "@/lib/toast";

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

interface LeaveBalance {
  casual: number;
  sick: number;
  earned: number;
  year: number;
}

interface ChangeLog {
  id: number;
  field: string;
  oldValue: string;
  newValue: string;
  createdAt: string;
  changedById: number;
}

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin",
  director: "Director",
  hr: "HR",
  hod: "HOD",
  sub_hod: "Sub HOD",
  employee: "Employee",
};

const FIELD_LABEL: Record<string, string> = {
  name: "Name",
  email: "Email",
  role: "Role",
  status: "Status",
  designation: "Designation",
  departmentId: "Department",
  subDepartmentId: "Sub-Department",
  profilePicture: "Profile Picture",
};

type Tab = "overview" | "history";

export default function EmployeeProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [emp, setEmp] = useState<EmployeeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("overview");
  const [history, setHistory] = useState<ChangeLog[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [leaveBalance, setLeaveBalance] = useState<LeaveBalance | null>(null);
  const myRole = typeof window !== "undefined" ? localStorage.getItem("role") ?? "" : "";
  const canSeeHistory = ["super_admin", "director", "hr"].includes(myRole);

  useEffect(() => {
    const year = new Date().getFullYear();
    Promise.all([
      apiJson<EmployeeDetail>(`/users/${id}`),
      canSeeHistory
        ? apiJson<LeaveBalance>(`/leave/admin/balance/${id}?year=${year}`).catch(() => null)
        : Promise.resolve(null),
    ]).then(([empData, bal]) => {
      setEmp(empData);
      setLeaveBalance(bal);
    }).catch(() => router.push("/employees"))
      .finally(() => setLoading(false));
  }, [id]);

  async function loadHistory() {
    if (historyLoaded) return;
    setHistoryLoading(true);
    try {
      const data = await apiJson<ChangeLog[]>(`/users/${id}/change-history`);
      setHistory(data ?? []);
      setHistoryLoaded(true);
    } catch (e) { toast.error((e as Error).message); } finally { setHistoryLoading(false); }
  }

  function switchTab(t: Tab) {
    setTab(t);
    if (t === "history") loadHistory();
  }

  if (loading) return <div className="p-8 text-center text-ink-muted">Loading…</div>;
  if (!emp) return null;

  const company = emp.companyMap?.[0]?.company;

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-5">
      {/* Back */}
      <button onClick={() => router.push("/employees")} className="text-[1.125rem] text-brand-500 hover:underline">
        ← Back to Employees
      </button>

      {/* Header card */}
      <div className="rounded-card border border-line bg-card p-6 flex gap-5 items-start">
        <div className="flex-shrink-0 w-16 h-16 rounded-full bg-brand-100 flex items-center justify-center text-[1.5rem] font-bold text-brand-600">
          {emp.name.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-[1.5rem] font-semibold text-ink">{emp.name}</h1>
          <p className="text-[1.125rem] text-ink-secondary">@{emp.username}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded-full bg-brand-50 px-3 py-0.5 text-[1.125rem] font-medium text-brand-700">
              {ROLE_LABEL[emp.role] ?? emp.role}
            </span>
            <span className={`rounded-full px-3 py-0.5 text-[1.125rem] font-medium capitalize ${
              emp.status === "active" ? "bg-green-50 text-green-700"
              : emp.status === "pending" ? "bg-yellow-50 text-yellow-700"
              : "bg-red-50 text-red-600"
            }`}>
              {emp.status}
            </span>
            {emp.designation && (
              <span className="rounded-full bg-surface px-3 py-0.5 text-[1.125rem] text-ink-secondary border border-line">
                {emp.designation}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-line">
        <button onClick={() => switchTab("overview")}
          className={`px-5 py-2 text-[1.125rem] font-medium transition-colors ${tab === "overview" ? "border-b-2 border-brand-500 text-brand-500" : "text-ink-secondary hover:text-ink"}`}>
          Overview
        </button>
        {canSeeHistory && (
          <button onClick={() => switchTab("history")}
            className={`px-5 py-2 text-[1.125rem] font-medium transition-colors ${tab === "history" ? "border-b-2 border-brand-500 text-brand-500" : "text-ink-secondary hover:text-ink"}`}>
            Change History
            {historyLoaded && history.length > 0 && (
              <span className="ml-1.5 rounded-full bg-brand-100 px-1.5 py-0.5 text-[1.125rem] font-semibold text-brand-700">{history.length}</span>
            )}
          </button>
        )}
      </div>

      {/* Tab content */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <InfoCard title="Company">
            {company ? (
              <InfoRow label="Company Name" value={company.name} highlight />
            ) : (
              <p className="text-[1.125rem] text-ink-muted">Not assigned to any company</p>
            )}
          </InfoCard>

          <InfoCard title="Department">
            <InfoRow label="Department" value={emp.department?.name} />
            <InfoRow label="Sub-Department" value={emp.subDepartment?.name} />
            {emp.role === "hod" && emp.hodOfSubDepartments && emp.hodOfSubDepartments.length > 0 && (
              <div className="mt-2">
                <p className="text-[1.125rem] font-medium text-ink-secondary mb-1">HOD of Sub-Departments:</p>
                <div className="flex flex-wrap gap-1">
                  {emp.hodOfSubDepartments.map((h) => (
                    <span key={h.subDepartment.id} className="rounded bg-orange-50 border border-orange-200 px-2 py-0.5 text-[1.125rem] text-orange-700">
                      {h.subDepartment.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {emp.role === "hr" && company && (
              <div className="mt-2">
                <span className="rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-[1.125rem] text-blue-700">
                  HR of {company.name}
                </span>
              </div>
            )}
          </InfoCard>

          <InfoCard title="Contact Info">
            <InfoRow label="Email" value={emp.email} />
            <InfoRow label="Phone" value={emp.profile?.contactNumber} />
            <InfoRow label="Employee ID" value={emp.profile?.employeeId} />
          </InfoCard>

          <InfoCard title="Employment">
            <InfoRow label="Date of Joining" value={emp.profile?.doj ? new Date(emp.profile.doj).toLocaleDateString("en-IN") : undefined} />
            <InfoRow label="Created At" value={new Date(emp.createdAt).toLocaleDateString("en-IN")} />
            <InfoRow label="Last Login" value={emp.lastLoginAt ? new Date(emp.lastLoginAt).toLocaleString("en-IN") : undefined} />
          </InfoCard>

          {leaveBalance && (
            <div className="sm:col-span-2 rounded-card border border-line bg-card p-4">
              <h2 className="mb-3 text-[1.125rem] font-semibold uppercase tracking-wide text-ink-muted">
                Leave Balance — {leaveBalance.year}
              </h2>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-blue-50 border border-blue-100 p-3 text-center">
                  <div className="text-[1.5rem] font-bold text-blue-600">{leaveBalance.casual}</div>
                  <div className="mt-0.5 text-[1.125rem] text-blue-500 font-medium">Casual</div>
                </div>
                <div className="rounded-lg bg-red-50 border border-red-100 p-3 text-center">
                  <div className="text-[1.5rem] font-bold text-red-500">{leaveBalance.sick}</div>
                  <div className="mt-0.5 text-[1.125rem] text-red-400 font-medium">Sick</div>
                </div>
                <div className="rounded-lg bg-green-50 border border-green-100 p-3 text-center">
                  <div className="text-[1.5rem] font-bold text-green-600">{leaveBalance.earned}</div>
                  <div className="mt-0.5 text-[1.125rem] text-green-500 font-medium">Earned</div>
                </div>
              </div>
              <div className="mt-2 text-right text-[1.125rem] text-ink-muted">
                Total: <span className="font-semibold text-ink">{Number(leaveBalance.casual) + Number(leaveBalance.sick) + Number(leaveBalance.earned)}</span> days remaining
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "history" && (
        <div className="rounded-card border border-line bg-card overflow-hidden">
          {historyLoading ? (
            <div className="py-12 text-center text-ink-muted">Loading…</div>
          ) : history.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-[1.125rem]">Koi change record nahi mila</div>
          ) : (
            <div className="divide-y divide-line">
              {history.map((log) => (
                <div key={log.id} className="px-5 py-4 flex gap-4 items-start hover:bg-surface-hover">
                  {/* Timeline dot */}
                  <div className="mt-1 flex-shrink-0 w-2.5 h-2.5 rounded-full bg-brand-400 ring-4 ring-brand-50" />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[1.125rem] font-semibold text-ink">
                        {FIELD_LABEL[log.field] ?? log.field}
                      </span>
                      <span className="text-[1.125rem] text-ink-muted">
                        {new Date(log.createdAt).toLocaleString("en-IN", {
                          day: "2-digit", month: "short", year: "numeric",
                          hour: "2-digit", minute: "2-digit",
                        })}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-2 flex-wrap text-[1.125rem]">
                      <span className="rounded bg-red-50 border border-red-100 px-2 py-0.5 text-red-600 line-through text-[1.125rem]">
                        {log.oldValue || "—"}
                      </span>
                      <span className="text-ink-muted text-[1.125rem]">→</span>
                      <span className="rounded bg-green-50 border border-green-100 px-2 py-0.5 text-green-700 font-medium text-[1.125rem]">
                        {log.newValue || "—"}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function InfoCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-card border border-line bg-card p-4">
      <h2 className="mb-3 text-[1.125rem] font-semibold uppercase tracking-wide text-ink-muted">{title}</h2>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function InfoRow({ label, value, highlight }: { label: string; value?: string | null; highlight?: boolean }) {
  return (
    <div className="flex justify-between gap-2 text-[1.125rem]">
      <span className="text-ink-secondary shrink-0">{label}</span>
      <span className={`text-right font-medium ${highlight ? "text-brand-600" : "text-ink"}`}>
        {value || "—"}
      </span>
    </div>
  );
}
