"use client";
import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const STAMPS = ["Attendance", "Leave", "Tasks", "SOPs", "Kaizen"];

const STEPS = [
  "Enter your details",
  "Verify your WhatsApp number",
  "Wait for approval, then sign in",
];

export default function AuthShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isSignup = pathname?.startsWith("/signup");

  useEffect(() => {
    const prevHtml = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
    };
  }, []);

  return (
    <div
      className={`grid h-screen w-full grid-cols-1 overflow-hidden lg:grid-cols-2 ${isSignup ? "lg:[direction:rtl]" : ""}`}
    >
      {/* Brand panel */}
      <aside
        dir="ltr"
        className="relative hidden h-full min-w-0 flex-col justify-between overflow-hidden border-r border-[#e5e7eb] lg:flex"
        style={{
          background:
            "radial-gradient(circle at 1px 1px, rgba(234,88,12,.13) 1px, transparent 0) 0 0 / 22px 22px, #fff7f1",
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-14 pt-12">
          <div
            className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] text-[13px] font-extrabold text-white"
            style={{ background: "#ea580c", fontFamily: "Manrope, sans-serif" }}
          >
            SRJ
          </div>
          <span
            className="text-[18px] font-bold text-[#111827]"
            style={{ fontFamily: "Manrope, sans-serif" }}
          >
            Sarthi
          </span>
        </div>

        {/* Middle content */}
        <div className="flex flex-1 items-center justify-center px-14">
          <div className="w-full max-w-[460px]">
            {/* Quote card */}
            <div
              className="w-full rounded-[20px] border border-[#e5e7eb] bg-white p-8 shadow-[0_18px_40px_-18px_rgba(234,88,12,.25)]"
              style={{ borderLeft: "6px solid #ea580c" }}
            >
              {isSignup ? (
                <>
                  <h2
                    className="mb-3 leading-snug text-[#111827]"
                    style={{ fontFamily: "Manrope, sans-serif", fontWeight: 800, fontSize: 28, letterSpacing: "-0.01em" }}
                  >
                    Every shift leaves a mark. Make it one worth keeping.
                  </h2>
                  <p className="mb-6 text-[15px] text-[#6b7280]">
                    Create your account in a minute. Your access is confirmed once your details are approved.
                  </p>
                  <ul className="space-y-3">
                    {STEPS.map((s, i) => (
                      <li
                        key={i}
                        className="flex items-center gap-3 rounded-[12px] border border-[#e5e7eb] bg-[#fff7f1] px-4 py-3 text-[14px] font-semibold text-[#111827]"
                      >
                        <span
                          className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full text-[12px] font-bold text-[#ea580c]"
                          style={{ background: "rgba(234,88,12,0.12)" }}
                        >
                          {i + 1}
                        </span>
                        {s}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <span
                    className="block leading-none text-[#ea580c]"
                    style={{ fontFamily: "Manrope, sans-serif", fontWeight: 800, fontSize: 80, height: 36 }}
                    aria-hidden
                  >
                    "
                  </span>
                  <blockquote
                    className="mb-6 mt-2 leading-snug text-[#111827]"
                    style={{ fontFamily: "Manrope, sans-serif", fontWeight: 700, fontSize: 26, letterSpacing: "-0.01em" }}
                  >
                    Every shift leaves a mark. Make it one worth keeping.
                  </blockquote>
                  <div className="flex items-center gap-2.5 text-[13px] font-semibold text-[#6b7280]">
                    <span className="inline-block h-0.5 w-7 rounded-full bg-[#ea580c]" />
                    Sarthi, daily Kaizen
                  </div>
                  <div className="mt-6 flex flex-wrap gap-2">
                    {STAMPS.map((s) => (
                      <span
                        key={s}
                        className="rounded-full border border-[#fed7c3] bg-[#fff7f1] px-3 py-1.5 text-[12px] font-semibold text-[#111827]"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <p className="px-14 pb-10 text-[13px] text-[#6b7280]">Together we build a better tomorrow.</p>
      </aside>

      {/* Form panel */}
      <main
        dir="ltr"
        className="no-scrollbar flex h-full min-w-0 flex-col overflow-y-auto overflow-x-hidden bg-white"
      >
        {/* Top bar */}
        <div className="flex shrink-0 items-center justify-between px-6 pt-6 sm:px-10 sm:pt-8 lg:px-16">
          <div className="flex items-center gap-2.5">
            <img src="/srj-logo.png" alt="SRJ" className="h-6 w-auto" />
            <span className="h-4 w-px bg-[#e5e7eb]" />
            <span
              className="text-[15px] font-bold tracking-tight text-[#111827]"
              style={{ fontFamily: "Manrope, sans-serif" }}
            >
              Sarthi
            </span>
          </div>
          {/* Sign in / Sign up link in top bar */}
          <div className="text-[14px] text-[#6b7280]">
            {isSignup ? (
              <>
                Already have an account?{" "}
                <Link href="/login" className="font-bold text-[#ea580c] hover:underline">
                  Sign in
                </Link>
              </>
            ) : (
              <>
                New here?{" "}
                <Link href="/signup" className="font-bold text-[#ea580c] hover:underline">
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Form content */}
        <div className="flex flex-1 items-start justify-center px-6 py-6 sm:px-10 lg:px-16 lg:py-8">
          <div className="w-full max-w-[520px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
