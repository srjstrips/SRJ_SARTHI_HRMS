import { createContext, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";
import type { Role } from "@sarthi/shared";
import { api, setSessionExpiredHandler } from "../api/client";
import { storage } from "./storage";

type User = { id: number; name: string; username: string; role: Role };
type Ctx = {
  user: User | null;
  signIn: (accessToken: string, refreshToken: string, user: User, remember?: boolean) => Promise<void>;
  signOut: () => Promise<void>;
  loading: boolean;
};

const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

async function registerExpoPushToken() {
  try {
    if (Platform.OS === "web") return;
    const Notifications = await import("expo-notifications") as any;
    if (!Notifications) return;
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") return;
    const pushToken = await Notifications.getExpoPushTokenAsync();
    await api("/notifications/push/register", {
      method: "POST",
      body: JSON.stringify({ token: pushToken.data, platform: "expo" }),
    });
  } catch { /* notifications optional */ }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));
    return () => setSessionExpiredHandler(null);
  }, []);

  useEffect(() => {
    (async () => {
      const raw = await storage.get("user");
      if (raw) setUser(JSON.parse(raw));
      setLoading(false);
    })();
  }, []);

  const signIn: Ctx["signIn"] = async (access, refresh, u, remember = true) => {
    // Clear any previous session from both stores, then pick where this one lives.
    await storage.del("accessToken"); await storage.del("refreshToken"); await storage.del("user");
    storage.setMode(remember ? "persist" : "session");
    await storage.set("accessToken", access);
    await storage.set("refreshToken", refresh);
    await storage.set("user", JSON.stringify(u));
    setUser(u);
    registerExpoPushToken();
  };

  const signOut = async () => {
    try { await api("/auth/logout", { method: "POST" }); } catch { /* ignore */ }
    await storage.del("accessToken");
    await storage.del("refreshToken");
    await storage.del("user");
    setUser(null);
  };

  return (
    <AuthCtx.Provider value={{ user, signIn, signOut, loading }}>
      {children}
    </AuthCtx.Provider>
  );
}
