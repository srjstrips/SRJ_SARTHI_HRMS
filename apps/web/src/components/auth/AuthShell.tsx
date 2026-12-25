"use client";
import { type ReactNode } from "react";
import { usePathname } from "next/navigation";
import SarthiLogo from "@/components/SarthiLogo";

export const HR_PHONE = "91300 33372";
const HR_TEL = "+919130033372";

const STEPS = [
  { title: "Your details", text: "Name, mobile, company and login" },
  { title: "Verify", text: "Enter the OTP sent on WhatsApp" },
  { title: "HR approval", text: "You can log in once HR approves" },
];

function HelpCard({ signup }: { signup: boolean }) {
  return (
    <a
      href={`tel:${HR_TEL}`}
      className="flex items-center gap-3.5 rounded-[14px] border border-white/10 bg-white/[0.06] p-3.5 transition-colors hover:bg-white/[0.09] lg:max-w-[460px] lg:gap-4 lg:p-4"
    >
      <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[10px] bg-[#EC6B24] text-white" aria-hidden>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
        </svg>
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] text-[#D6D3D1]">Need help {signup ? "signing up" : "logging in"}? Call HR</span>
        <span className="block text-[21px] font-bold leading-tight tracking-wide text-white">{HR_PHONE}</span>
      </span>
    </a>
  );
}

function Brand() {
  return (
    <div>
      <SarthiLogo variant="white" className="h-11 w-auto" priority />
      <div className="mt-1.5 flex items-center gap-2 text-[15px] text-[#D6D3D1]">
        SRJ Steel
        <span className="h-1.5 w-1.5 rounded-full bg-[#EC6B24]" aria-hidden />
        <span className="font-bold tracking-[0.18em] text-[#FDBA74]">HRMS</span>
      </div>
    </div>
  );
}

export default function AuthShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const signup = pathname.startsWith("/signup");
  const reset = pathname.startsWith("/forgot-password") || pathname.startsWith("/forgot-username");

  const title = signup ? "Join the SARTHI team" : reset ? "Get back into your account" : "Together we build a better tomorrow";
  const text = signup
    ? "Fill in your details, verify your WhatsApp number and wait for HR approval."
    : reset
      ? (pathname.startsWith("/forgot-username") ? "Verify your WhatsApp number to see the username on it." : "Verify your WhatsApp number and set a new password.")
      : "See your tasks, apply for leave and talk to your team – all in one place.";

  return (
    <div className="flex min-h-screen w-full flex-col bg-background lg:flex-row">
      {/* Dark brand panel: on top on phones, on the left on wide screens */}
      {signup ? (
        <aside className="flex flex-col bg-ink-800 px-[22px] pb-[26px] pt-7 text-white lg:sticky lg:top-0 lg:h-screen lg:w-[36%] lg:max-w-[560px] lg:shrink-0 lg:px-14 lg:pb-14 lg:pt-[60px]">
          <Brand />
          <span className="mt-6 block h-1 w-12 rounded-full bg-[#EC6B24] lg:mt-14" aria-hidden />
          <p className="mt-5 text-[28px] font-bold leading-[34px] tracking-tight lg:mt-7 lg:text-[36px] lg:leading-[44px]">{title}</p>
          <p className="mt-3 max-w-[460px] text-[16px] leading-[25px] text-[#E7E5E4] lg:mt-4 lg:text-[17px] lg:leading-[27px]">{text}</p>

          <ol className="mt-12 hidden lg:block" aria-label="Sign-up steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative flex gap-4 pb-9 last:pb-0">
                {i < STEPS.length - 1 && <span className="absolute left-[16px] top-[38px] h-[calc(100%-42px)] w-px bg-white/20" aria-hidden />}
                <span
                  className={`grid h-[33px] w-[33px] shrink-0 place-items-center rounded-full text-[15px] font-bold ${
                    i === 0 ? "bg-[#EC6B24] text-white" : "border border-white/30 text-[#E7E5E4]"
                  }`}
                >
                  {i + 1}
                </span>
                <span>
                  <span className="block text-[17px] font-bold leading-6 text-white">{s.title}</span>
                  <span className="block text-[15px] leading-6 text-[#A8A29E]">{s.text}</span>
                </span>
              </li>
            ))}
          </ol>

          <div className="mt-6 lg:mt-auto"><HelpCard signup /></div>
        </aside>
      ) : (
        <aside className="flex flex-col bg-ink-800 px-[22px] pb-[26px] pt-7 text-white lg:sticky lg:top-0 lg:h-screen lg:w-[48.6%] lg:max-w-[760px] lg:shrink-0 lg:justify-between lg:px-16 lg:pb-14 lg:pt-[60px]">
          <Brand />
          <div className="mt-8 lg:mt-0">
            <span className="mb-9 hidden h-1 w-12 rounded-full bg-[#EC6B24] lg:block" aria-hidden />
            <p className="max-w-[560px] text-[28px] font-bold leading-[34px] tracking-tight lg:text-[40px] lg:leading-[48px]">{title}</p>
            <p className="mt-3 max-w-[500px] text-[16px] leading-[25px] text-[#E7E5E4] lg:mt-5 lg:text-[17px] lg:leading-[28px]">{text}</p>
            <ul className="mt-8 hidden flex-wrap gap-2.5 lg:flex" aria-label="What you can do">
              {["Tasks", "Leave", "Chat"].map((c) => (
                <li key={c} className="flex h-[35px] items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 text-[15px] text-[#E7E5E4]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#EC6B24]" aria-hidden />
                  {c}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-6 lg:mt-0"><HelpCard signup={false} /></div>
        </aside>
      )}

      {/* Form card */}
      <main className={`flex flex-1 flex-col items-center px-4 pb-8 pt-6 lg:px-10 ${signup ? "lg:justify-start lg:pt-12" : "lg:justify-center lg:py-10"}`}>
        <div
          className={`w-full rounded-[20px] border border-[#EFE7DD] bg-white px-5 pb-7 pt-6 shadow-[0_20px_50px_-28px_rgba(120,53,15,0.22)] ${
            signup ? "max-w-[600px] lg:px-10 lg:py-10" : "max-w-[420px] lg:px-9 lg:py-9"
          }`}
        >
          {children}
        </div>
        <p className="mt-6 text-center text-[14px] text-[#A8A29E]">© SRJ Steel · SARTHI HRMS</p>
      </main>
    </div>
  );
}
