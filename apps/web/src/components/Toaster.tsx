"use client";
import { useEffect, useState } from "react";
import type { ToastDetail } from "@/lib/toast";

const STYLE: Record<string, string> = {
  error: "border-red-300 bg-red-50 text-red-900",
  success: "border-green-300 bg-green-50 text-green-900",
  info: "border-blue-300 bg-blue-50 text-blue-900",
};

export default function Toaster() {
  const [items, setItems] = useState<ToastDetail[]>([]);

  useEffect(() => {
    function onToast(e: Event) {
      const t = (e as CustomEvent<ToastDetail>).detail;
      setItems((cur) => [...cur.slice(-3), t]);
      setTimeout(() => setItems((cur) => cur.filter((x) => x.id !== t.id)), t.kind === "error" ? 8000 : 4000);
    }
    window.addEventListener("app:toast", onToast);
    return () => window.removeEventListener("app:toast", onToast);
  }, []);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-3" aria-live="assertive">
      {items.map((t) => (
        <div key={t.id} role={t.kind === "error" ? "alert" : "status"}
          className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border px-4 py-3 text-[1.125rem] shadow-lg ${STYLE[t.kind]}`}>
          <span className="flex-1 leading-snug">{t.message}</span>
          <button onClick={() => setItems((cur) => cur.filter((x) => x.id !== t.id))}
            aria-label="Close message" className="-m-2 p-2 text-[1.125rem] leading-none opacity-70 hover:opacity-100">×</button>
        </div>
      ))}
    </div>
  );
}
