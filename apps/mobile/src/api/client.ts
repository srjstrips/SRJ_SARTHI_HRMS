import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";

const baseUrl =
  (Constants.expoConfig?.extra as { apiUrl?: string })?.apiUrl ??
  "http://localhost:4000";

export async function api<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = await SecureStore.getItemAsync("accessToken");
  const res = await fetch(`${baseUrl}/api${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message ?? "Request failed");
  }
  return res.json() as Promise<T>;
}
