"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type PendingUser = {
  id: number;
  name: string;
  username: string;
  designation: string | null;
  department: { name: string } | null;
  profile: { contactNumber: string } | null;
};

export default function Dashboard() {
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    const r = localStorage.getItem("role");
    if (!token) {
      router.replace("/login");
      return;
    }
    setRole(r);
    if (r && ["super_admin", "director", "hr"].includes(r)) {
      fetch("/api/users/signups/pending", {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => res.json())
        .then((data) => setPending(Array.isArray(data) ? data : []))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [router]);

  async function act(id: number, action: "approve" | "reject") {
    const token = localStorage.getItem("accessToken");
    const res = await fetch(`/api/users/signups/${id}/${action}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) setPending((p) => p.filter((u) => u.id !== id));
  }

  function logout() {
    localStorage.clear();
    router.replace("/login");
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <div className="flex items-center gap-3 text-sm">
          <Link href="/tasks" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">Tasks</Link>
          <Link href="/notices" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">Notices</Link>
          <Link href="/complaints" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">Complaints</Link>
          <Link href="/checklists" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">Checklists</Link>
          <Link href="/leave" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">Leave</Link>
          <Link href="/chat" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">Chat</Link>
          <Link href="/sops" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">SOPs</Link>
          <Link href="/kaizen" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">Kaizen</Link>
          <Link href="/kra" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">My KRA</Link>
          {role === "hod" && (
            <Link href="/kra/team" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">Team KRA</Link>
          )}
          <Link href="/kra/insights" className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100">Insights</Link>
          <span className="rounded bg-slate-200 px-2 py-1">{role}</span>
          <button onClick={logout} className="text-slate-600 underline">Logout</button>
        </div>
      </div>

      {role && ["super_admin", "director", "hr"].includes(role) && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">
            Pending signups ({pending.length})
          </h2>
          {loading ? (
            <p className="mt-3 text-slate-500">Loading…</p>
          ) : pending.length === 0 ? (
            <p className="mt-3 text-slate-500">No pending signups.</p>
          ) : (
            <div className="mt-4 overflow-hidden rounded border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="px-3 py-2 text-left">Name</th>
                    <th className="px-3 py-2 text-left">Username</th>
                    <th className="px-3 py-2 text-left">Department</th>
                    <th className="px-3 py-2 text-left">Phone</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pending.map((u) => (
                    <tr key={u.id} className="border-t border-slate-200">
                      <td className="px-3 py-2">{u.name}</td>
                      <td className="px-3 py-2">{u.username}</td>
                      <td className="px-3 py-2">{u.department?.name ?? "—"}</td>
                      <td className="px-3 py-2">{u.profile?.contactNumber ?? "—"}</td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={() => act(u.id, "approve")}
                          className="mr-2 rounded bg-emerald-600 px-3 py-1 text-white hover:bg-emerald-700"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Reject ${u.name}? This deletes the signup.`))
                              act(u.id, "reject");
                          }}
                          className="rounded border border-red-500 px-3 py-1 text-red-600 hover:bg-red-50"
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
