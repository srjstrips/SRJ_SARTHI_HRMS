import * as SecureStore from "expo-secure-store";

// Loaded from app.json extra.apiUrl at build time
const getBaseUrl = () => {
  try {
    const Constants = require("expo-constants").default;
    return (Constants.expoConfig?.extra as { apiUrl?: string })?.apiUrl ?? "http://187.53.130.173:8000";
  } catch {
    return "http://187.53.130.173:8000";
  }
};

async function refreshAccessToken(): Promise<string | null> {
  try {
    const refreshToken = await SecureStore.getItemAsync("refreshToken");
    if (!refreshToken) return null;
    const baseUrl = getBaseUrl();
    const res = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    await SecureStore.setItemAsync("accessToken", data.accessToken);
    if (data.refreshToken) await SecureStore.setItemAsync("refreshToken", data.refreshToken);
    return data.accessToken;
  } catch {
    return null;
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const baseUrl = getBaseUrl();
  let token = await SecureStore.getItemAsync("accessToken");

  const doFetch = async (t: string | null) =>
    fetch(`${baseUrl}/api${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(t ? { Authorization: `Bearer ${t}` } : {}),
        ...(init.headers ?? {}),
      },
    });

  let res = await doFetch(token);

  // Auto-refresh on 401
  if (res.status === 401 && token) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      res = await doFetch(newToken);
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message ?? "Request failed");
  }
  return res.json() as Promise<T>;
}
