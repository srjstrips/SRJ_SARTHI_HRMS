import { disconnectSocket } from "./socket";
let refreshPromise: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  const refreshToken = typeof window !== "undefined" ? localStorage.getItem("refreshToken") : null;
  if (!refreshToken) return false;
  try {
    const res = await fetch("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("refreshToken", data.refreshToken);
    return true;
  } catch {
    return false;
  }
}

function goToLogin() {
  if (typeof window === "undefined") return;
  disconnectSocket();
  localStorage.clear();
  window.location.href = "/login";
}

export async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (res.status !== 401 || path.startsWith("/auth/")) return res;

  // Try a single token refresh, de-duplicated across concurrent requests.
  refreshPromise ??= doRefresh().finally(() => {
    refreshPromise = null;
  });
  const refreshed = await refreshPromise;

  if (!refreshed) {
    goToLogin();
    return res;
  }

  const newToken = localStorage.getItem("accessToken");
  return fetch(`/api${path}`, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      ...(newToken ? { Authorization: `Bearer ${newToken}` } : {}),
    },
  });
}

export async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await authFetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message ?? "Request failed");
  }
  return res.json() as Promise<T>;
}
