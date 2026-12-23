// Small client-only helpers for the text-size control and the "keep me logged in" choice.

export const TEXT_SCALES = [100, 112, 125] as const;
export type TextScale = (typeof TEXT_SCALES)[number];

export function getTextScale(): TextScale {
  if (typeof window === "undefined") return 100;
  const n = Number(localStorage.getItem("textScale"));
  return (TEXT_SCALES as readonly number[]).includes(n) ? (n as TextScale) : 100;
}

export function setTextScale(n: TextScale) {
  localStorage.setItem("textScale", String(n));
  document.documentElement.style.fontSize = `${(16 * n) / 100}px`;
}

/**
 * "Keep me logged in" unticked: the login stays in localStorage (the rest of the app reads it
 * from there) but is marked session-only. When the browser is closed and reopened, the
 * marker's companion in sessionStorage is gone, so we clear the login.
 */
export function markSessionOnly(sessionOnly: boolean) {
  if (sessionOnly) localStorage.setItem("sessionOnly", "1");
  else localStorage.removeItem("sessionOnly");
  sessionStorage.setItem("sessionAlive", "1");
}

export function enforceSessionOnly() {
  if (localStorage.getItem("sessionOnly") === "1" && sessionStorage.getItem("sessionAlive") !== "1") {
    const keep = localStorage.getItem("textScale");
    localStorage.clear();
    if (keep) localStorage.setItem("textScale", keep);
  }
  sessionStorage.setItem("sessionAlive", "1");
}
