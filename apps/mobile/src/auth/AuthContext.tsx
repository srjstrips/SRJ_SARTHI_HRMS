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
  /** Patch the saved user (e.g. after a username change). */
  updateUser: (patch: Partial<User>) => Promise<void>;
  loading: boolean;
};

const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

async function registerExpoPushToken() {
  try {
    if (Platform.OS === "web") return;
    const Notifications = require("expo-notifications") as typeof import("expo-notifications");
    const Device = require("expo-device") as typeof import("expo-device");
    if (!Device.isDevice) return; // emulators cannot receive push
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", { name: "default", importance: Notifications.AndroidImportance.HIGH });
    }
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") return;
    // EAS project id (set by `eas init`); required for Expo push tokens.
    const Constants = require("expo-constants").default;
    const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
    const pushToken = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    // The API sends Expo pushes only to "android" / "ios" tokens.
    await api("/notifications/push/register", {
      method: "POST",
      body: JSON.stringify({ token: pushToken.data, platform: Platform.OS }),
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

  const updateUser: Ctx["updateUser"] = async (patch) => {
    if (!user) return;
    const u = { ...user, ...patch };
    await storage.set("user", JSON.stringify(u));
    setUser(u);
  };

  return (
    <AuthCtx.Provider value={{ user, signIn, signOut, updateUser, loading }}>
      {children}
    </AuthCtx.Provider>
  );
}
