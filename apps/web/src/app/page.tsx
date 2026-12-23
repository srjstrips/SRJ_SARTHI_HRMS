import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center px-6 py-16 text-center">
      <div className="flex items-end gap-1">
        <span className="font-display text-[38px] font-bold tracking-tight text-ink">SARTHI</span>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" className="mb-1 text-brand">
          <path d="M12 2l1.5 6 6 1.5-6 1.5L12 17l-1.5-6-6-1.5 6-1.5z" fill="currentColor" />
        </svg>
      </div>
      <p className="mt-2 text-[1.125rem] font-semibold tracking-[0.18em] text-ink-muted">
        HR MANAGEMENT SYSTEM
      </p>
      <p className="mt-6 max-w-lg text-[1.125rem] text-ink-secondary">
        Internal HR system for SRJ. Signup, SOP, Kaizen, KRA, tasks, chat and more.
      </p>
      <div className="mt-8 flex gap-3">
        <Link
          href="/login"
          className="inline-flex h-11 items-center rounded-lg bg-brand px-5 text-[1.125rem] font-medium text-white hover:bg-brand-hover"
        >
          Sign in
        </Link>
        <Link
          href="/signup"
          className="inline-flex h-11 items-center rounded-lg border border-line bg-white px-5 text-[1.125rem] font-medium text-ink hover:bg-sidebar"
        >
          Create account
        </Link>
      </div>
    </main>
  );
}
