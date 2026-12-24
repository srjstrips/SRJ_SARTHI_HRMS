import Link from "next/link";
import SarthiLogo from "@/components/SarthiLogo";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center px-6 py-16 text-center">
      <SarthiLogo className="h-14 w-auto" priority />
      <p className="mt-2 text-base font-semibold tracking-[0.18em] text-ink-muted">
        HR MANAGEMENT SYSTEM
      </p>
      <p className="mt-6 max-w-lg text-base text-ink-secondary">
        Internal HR system for SRJ. Signup, SOP, Kaizen, KRA, tasks, chat and more.
      </p>
      <div className="mt-8 flex gap-3">
        <Link
          href="/login"
          className="inline-flex h-11 items-center rounded-lg bg-brand px-5 text-base font-medium text-white hover:bg-brand-hover"
        >
          Sign in
        </Link>
        <Link
          href="/signup"
          className="inline-flex h-11 items-center rounded-lg border border-line bg-white px-5 text-base font-medium text-ink hover:bg-sidebar"
        >
          Create account
        </Link>
      </div>
    </main>
  );
}
