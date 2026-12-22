export type ToastKind = "error" | "success" | "info";
export interface ToastDetail { id: number; kind: ToastKind; message: string }

let seq = 0;

/** Plain-language version of common network/technical errors. */
function friendly(message: string): string {
  const m = (message || "").trim();
  if (!m) return "Kuch gadbad ho gayi. Dobara try karein.";
  if (/failed to fetch|networkerror|load failed/i.test(m)) {
    return "Server se connection nahi ho paaya. Internet check karke dobara try karein.";
  }
  if (/^forbidden$/i.test(m)) return "Aapko ye karne ki permission nahi hai.";
  if (/^unauthorized$/i.test(m)) return "Session khatam ho gaya. Dobara login karein.";
  return m;
}

function emit(kind: ToastKind, message: string) {
  if (typeof window === "undefined") return;
  const detail: ToastDetail = { id: ++seq, kind, message: kind === "error" ? friendly(message) : message };
  window.dispatchEvent(new CustomEvent<ToastDetail>("app:toast", { detail }));
}

export const toast = {
  error: (message: string) => emit("error", message),
  success: (message: string) => emit("success", message),
  info: (message: string) => emit("info", message),
};
