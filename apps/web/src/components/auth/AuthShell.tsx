"use client";
import { type ReactNode } from "react";
import { usePathname } from "next/navigation";
import SarthiLogo from "@/components/SarthiLogo";

export const HR_PHONE = "91300 33372";
const HR_TEL = "+919130033372";

const COPY = {
  login: {
    title: "Together we build a better tomorrow",
    text: "See your tasks, apply for leave and talk to your team – all in one place.",
    chips: ["Tasks", "Leave", "Chat"],
  },
  signup: {
    title: "Join the SARTHI team",
    text: "Fill in your details, verify your WhatsApp number and wait for HR approval.",
    chips: ["1 · Your details", "2 · Verify", "3 · Approval"],
  },
  reset: {
    title: "Get back into your account",
    text: "Verify your WhatsApp number and set a new password.",
    chips: ["Tasks", "Leave", "Chat"],
  },
};

function HelpCard() {
  return (
    <a
      href={`tel:${HR_TEL}`}
      className="flex items-center gap-4 rounded-[16px] border border-white/10 bg-white/[0.05] p-4 transition-colors hover:bg-white/[0.08]"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] bg-[#EC6B24] text-white" aria-hidden>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
        </svg>
      </span>
      <span className="min-w-0">
        <span className="block text-base text-[#D6D3D1]">Need help logging in? Call HR</span>
        <span className="block text-[1.125rem] font-bold tracking-wide text-white">{HR_PHONE}</span>
      </span>
    </a>
  );
}

export default function AuthShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const copy = pathname.startsWith("/signup") ? COPY.signup : pathname.startsWith("/forgot-password") ? COPY.reset : COPY.login;

  return (
    <div className="flex min-h-screen w-full flex-col bg-background lg:flex-row">
      {/* Dark brand panel: on top on phones, on the left on wide screens */}
      <aside className="flex flex-col gap-7 bg-ink-800 px-6 pb-8 pt-10 text-white sm:px-10 lg:sticky lg:top-0 lg:h-screen lg:w-[40%] lg:max-w-[720px] lg:justify-center lg:gap-12 lg:px-16 lg:py-12">
        <div>
          <SarthiLogo variant="white" className="h-10 w-auto sm:h-11" priority />
          <div className="mt-2 flex items-center gap-3 text-base text-[#D6D3D1]">
            SRJ Steel
            <span className="h-1.5 w-1.5 rounded-full bg-[#EC6B24]" aria-hidden />
            <span className="font-bold tracking-[0.18em] text-[#FDBA74]">HRMS</span>
          </div>
        </div>

        <div>
          <span className="mb-8 hidden h-1.5 w-16 rounded-full bg-[#EC6B24] lg:block" aria-hidden />
          <p className="max-w-[760px] text-[1.375rem] font-bold leading-tight sm:text-[1.75rem]">{copy.title}</p>
          <p className="mt-3 max-w-[560px] text-base leading-relaxed text-[#E7E5E4] lg:mt-4">{copy.text}</p>
          <ul className="mt-7 hidden flex-wrap gap-3 lg:flex" aria-label="What you can do">
            {copy.chips.map((c) => (
              <li key={c} className="flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-base text-[#E7E5E4]">
                <span className="h-2 w-2 rounded-full bg-[#EC6B24]" aria-hidden />
                {c}
              </li>
            ))}
          </ul>
        </div>

        <div className="max-w-[480px]"><HelpCard /></div>
      </aside>

      {/* Form card */}
      <main className="flex flex-1 flex-col items-center justify-start px-4 py-6 sm:px-8 lg:justify-center lg:py-8">
        <div className="w-full max-w-[440px] rounded-[20px] border border-[#EFE7DD] bg-white px-5 py-6 shadow-[0_24px_60px_-28px_rgba(120,53,15,0.18)] sm:px-8 sm:py-7">
          {children}
        </div>
        <p className="mt-5 text-center text-sm text-[#78716C]">© SRJ Steel · SARTHI HRMS</p>
      </main>
    </div>
  );
}
