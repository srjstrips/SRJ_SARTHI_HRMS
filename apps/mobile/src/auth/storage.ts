import { Platform } from "react-native";

// Two places a session can live:
//  - persistent: survives closing the app/tab ("Remember me" ticked)
//  - session:    gone when the tab/app closes ("Remember me" unticked)
//      web    -> sessionStorage (survives reloads, dies with the tab)
//      native -> in-memory (dies when the app is killed)
const isWeb = Platform.OS === "web";
const mem = new Map<string, string>();

const session = {
  async get(k: string): Promise<string | null> { return isWeb ? sessionStorage.getItem(k) : mem.get(k) ?? null; },
  async set(k: string, v: string): Promise<void> { if (isWeb) sessionStorage.setItem(k, v); else mem.set(k, v); },
  async del(k: string): Promise<void> { if (isWeb) sessionStorage.removeItem(k); else mem.delete(k); },
};

const persistent = {
  async get(k: string): Promise<string | null> {
    if (isWeb) return localStorage.getItem(k);
    const SS = await import("expo-secure-store");
    return SS.getItemAsync(k);
  },
  async set(k: string, v: string): Promise<void> {
    if (isWeb) { localStorage.setItem(k, v); return; }
    const SS = await import("expo-secure-store");
    return SS.setItemAsync(k, v);
  },
  async del(k: string): Promise<void> {
    if (isWeb) { localStorage.removeItem(k); return; }
    const SS = await import("expo-secure-store");
    return SS.deleteItemAsync(k);
  },
};

// Set at sign-in. After an app restart it is null, and each key is written
// back to whichever store it was read from.
let mode: "persist" | "session" | null = null;

export const storage = {
  setMode(m: "persist" | "session") { mode = m; },
  async get(k: string): Promise<string | null> {
    return (await session.get(k)) ?? (await persistent.get(k));
  },
  async set(k: string, v: string): Promise<void> {
    const useSession = mode ? mode === "session" : (await session.get(k)) != null;
    await (useSession ? session : persistent).set(k, v);
  },
  async del(k: string): Promise<void> {
    await session.del(k);
    await persistent.del(k);
  },
};

// "Remember me" also remembers the username (never the password) for prefill.
const REMEMBERED_KEY = "rememberedUsername";
export const rememberedUsername = {
  get: () => persistent.get(REMEMBERED_KEY),
  set: (u: string) => persistent.set(REMEMBERED_KEY, u),
  clear: () => persistent.del(REMEMBERED_KEY),
};
