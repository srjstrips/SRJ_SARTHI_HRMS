"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoginSchema } from "@sarthi/shared";
import { Button, Input, Field } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = LoginSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) throw new Error((await res.json()).message ?? "Login failed");
      const data = await res.json();
      localStorage.setItem("accessToken", data.accessToken);
      localStorage.setItem("refreshToken", data.refreshToken);
      localStorage.setItem("role", data.user.role);
      localStorage.setItem("userName", data.user.name ?? "");
      router.push("/dashboard");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-sidebar px-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <div className="flex items-end gap-1">
            <span className="font-display text-[26px] font-bold tracking-tight text-ink">SARTHI</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="mb-0.5 text-brand">
              <path d="M12 2l1.5 6 6 1.5-6 1.5L12 17l-1.5-6-6-1.5 6-1.5z" fill="currentColor" />
            </svg>
          </div>
        </div>

        <div className="rounded-card border border-line bg-card p-6">
          <h1 className="font-display text-[22px] font-semibold text-ink">Sign in</h1>
          <p className="mt-1 text-[13px] text-ink-secondary">Use your Sarthi credentials</p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <Field label="Username">
              <Input
                autoComplete="username"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="your.username"
              />
            </Field>
            <Field label="Password">
              <Input
                type="password"
                autoComplete="current-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="••••••••"
              />
            </Field>
            {error && <p className="text-[13px] text-danger">{error}</p>}
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="mt-6 text-center text-[13px] text-ink-secondary">
            New here?{" "}
            <Link href="/signup" className="text-brand hover:text-brand-hover">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
