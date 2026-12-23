import { Platform } from "react-native";

// EXPO_PUBLIC_API_URL (from .env) is inlined at bundle time and works on every
// platform, including web — unlike app.json's extra.apiUrl, which expo-constants
// cannot read on web unless the dev server injects a manifest into the page.
const getBaseUrl = () => {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  try {
    const Constants = require("expo-constants").default;
    return (Constants.expoConfig?.extra as { apiUrl?: string })?.apiUrl ?? "http://187.53.130.173:8000";
  } catch {
    return "http://187.53.130.173:8000";
  }
};

const storage = {
  async get(key: string): Promise<string | null> {
    if (Platform.OS === "web") return localStorage.getItem(key);
    const SS = await import("expo-secure-store");
    return SS.getItemAsync(key);
  },
  async set(key: string, value: string): Promise<void> {
    if (Platform.OS === "web") { localStorage.setItem(key, value); return; }
    const SS = await import("expo-secure-store");
    return SS.setItemAsync(key, value);
  },
  async del(key: string): Promise<void> {
    if (Platform.OS === "web") { localStorage.removeItem(key); return; }
    const SS = await import("expo-secure-store");
    return SS.deleteItemAsync(key);
  },
};

// Called when the refresh token no longer works, so the app can drop the stale
// session and show the login screen instead of failing silently on every call.
let sessionExpiredHandler: (() => void) | null = null;
export function setSessionExpiredHandler(fn: (() => void) | null) { sessionExpiredHandler = fn; }

async function refreshAccessToken(): Promise<string | null> {
  try {
    const refreshToken = await storage.get("refreshToken");
    if (!refreshToken) return null;
    const baseUrl = getBaseUrl();
    const res = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    await storage.set("accessToken", data.accessToken);
    if (data.refreshToken) await storage.set("refreshToken", data.refreshToken);
    return data.accessToken;
  } catch {
    return null;
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const baseUrl = getBaseUrl();
  let token = await storage.get("accessToken");

  const doFetch = async (t: string | null) =>
    fetch(`${baseUrl}/api${path}`, {
      ...init,
      headers: {
        // FormData (file uploads) must set its own multipart boundary.
        ...(typeof FormData !== "undefined" && init.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...(t ? { Authorization: `Bearer ${t}` } : {}),
        ...(init.headers ?? {}),
      },
    });

  let res = await doFetch(token);

  // Auto-refresh on 401
  // (also when no access token is stored but a stale "user" is, so the app returns to login)
  if (res.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      res = await doFetch(newToken);
    } else {
      await storage.del("accessToken");
      await storage.del("refreshToken");
      await storage.del("user");
      sessionExpiredHandler?.();
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message ?? "Request failed");
  }
  return res.json() as Promise<T>;
}

/** Authenticated binary download (chat files). Returns the raw Response so callers can read a blob. */
export async function apiFile(path: string): Promise<Response> {
  const baseUrl = getBaseUrl();
  const go = async (t: string | null) =>
    fetch(`${baseUrl}/api${path}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} });
  let res = await go(await storage.get("accessToken"));
  if (res.status === 401) {
    const nt = await refreshAccessToken();
    if (nt) res = await go(nt);
  }
  return res;
}
