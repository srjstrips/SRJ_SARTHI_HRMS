import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="text-4xl font-bold">Sarthi HRMS</h1>
      <p className="mt-3 text-slate-600">
        Internal HR system for SRJ. Signup, SOP workflow, Kaizen, KRA, chat.
      </p>
      <div className="mt-8 flex gap-4">
        <Link
          href="/login"
          className="rounded bg-slate-900 px-5 py-2.5 text-white hover:bg-slate-700"
        >
          Login
        </Link>
        <Link
          href="/signup"
          className="rounded border border-slate-300 px-5 py-2.5 hover:bg-slate-100"
        >
          Sign up
        </Link>
      </div>
    </main>
  );
}
