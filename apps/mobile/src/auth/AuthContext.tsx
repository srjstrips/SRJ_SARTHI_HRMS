import { createContext, useContext, useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";
import type { Role } from "@sarthi/shared";
import { api } from "../api/client";

type User = { id: number; name: string; username: string; role: Role };
type Ctx = {
  user: User | null;
  signIn: (accessToken: string, refreshToken: string, user: User) => Promise<void>;
  signOut: () => Promise<void>;
  loading: boolean;
};

const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

async function registerExpoPushToken() {
  try {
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
    (async () => {
      const raw = await SecureStore.getItemAsync("user");
      if (raw) setUser(JSON.parse(raw));
      setLoading(false);
    })();
  }, []);

  const signIn: Ctx["signIn"] = async (access, refresh, u) => {
    await SecureStore.setItemAsync("accessToken", access);
    await SecureStore.setItemAsync("refreshToken", refresh);
    await SecureStore.setItemAsync("user", JSON.stringify(u));
    setUser(u);
    // Register push token in background
    registerExpoPushToken();
  };

  const signOut = async () => {
    try { await api("/auth/logout", { method: "POST" }); } catch { /* ignore */ }
    await SecureStore.deleteItemAsync("accessToken");
    await SecureStore.deleteItemAsync("refreshToken");
    await SecureStore.deleteItemAsync("user");
    setUser(null);
  };

  return (
    <AuthCtx.Provider value={{ user, signIn, signOut, loading }}>
      {children}
    </AuthCtx.Provider>
  );
}
