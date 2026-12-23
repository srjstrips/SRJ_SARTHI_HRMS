"use client";
import { type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const STEPS = [
  "Enter your details",
  "Verify your WhatsApp number",
  "Wait for approval, then sign in",
];

export default function AuthShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isSignup = pathname?.startsWith("/signup");

  return (
    <div className="flex min-h-screen w-full flex-col bg-background lg:flex-row">
      {/* Dark brand panel */}
      <aside className="flex flex-col justify-between gap-10 bg-ink-800 px-6 py-8 text-white sm:px-10 lg:min-h-screen lg:flex-1 lg:basis-[420px] lg:px-16 lg:py-16">
        <div className="flex items-center gap-3.5">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand text-[1.875rem] font-bold" aria-hidden>S</span>
          <div>
            <div className="text-[2rem] font-bold tracking-wide">SARTHI</div>
            <div className="text-[1.0625rem] text-[#D6D3D1]">SRJ Steel · HR system</div>
          </div>
        </div>

        <div className="hidden lg:block">
          <p className="max-w-[560px] text-[3.25rem] font-bold leading-[1.15]">
            {isSignup ? "Join the SARTHI team" : "Together we build a better tomorrow"}
          </p>
          {isSignup ? (
            <ol className="mt-8 max-w-[520px] space-y-3">
              {STEPS.map((s, i) => (
                <li key={s} className="flex items-center gap-4 text-[1.3125rem] text-[#E7E5E4]">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-[1.125rem] font-bold text-white">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-5 max-w-[520px] text-[1.3125rem] leading-normal text-[#E7E5E4]">
              Mark attendance, apply for leave and see your work – all in one place.
            </p>
          )}
        </div>

        {/* TODO: replace the placeholder with the HR phone number */}
        <p className="hidden text-[1.0625rem] text-[#D6D3D1] lg:block">Need help logging in? Call HR on [HR PHONE NUMBER]</p>
      </aside>

      {/* Form panel */}
      <main className="flex flex-1 basis-[480px] items-start justify-center px-5 py-8 sm:px-8 lg:items-center lg:py-12">
        <div className="w-full max-w-[460px]">
          {children}
          <p className="mt-8 text-center text-[1.0625rem] text-ink-muted lg:hidden">Need help logging in? Call HR on [HR PHONE NUMBER]</p>
          <p className="sr-only"><Link href={isSignup ? "/login" : "/signup"}>{isSignup ? "Log in" : "Sign up"}</Link></p>
        </div>
      </main>
    </div>
  );
}
