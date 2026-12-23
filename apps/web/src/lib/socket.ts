"use client";
import { io, type Socket } from "socket.io-client";

let socket: Socket | null = null;

/** Where the API (and its socket server) lives. NEXT_PUBLIC_API_URL is baked in at build time. */
function apiUrl(): string {
  // Opened through a domain on the normal ports (e.g. https://sarthi.srjworld.in):
  // nginx forwards /socket.io/ to the API, so use the page's own origin.
  // (Calling http://IP:8000 from an https page would be blocked by the browser.)
  if (typeof window !== "undefined" && !window.location.port && !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) {
    return window.location.origin;
  }
  const env = process.env.NEXT_PUBLIC_API_URL;
  if (env && !/localhost|127\.0\.0\.1/.test(env)) return env;
  if (typeof window !== "undefined") {
    const h = window.location.hostname;
    if (h === "localhost" || h === "127.0.0.1") return env || "http://localhost:4000";
    return `${window.location.protocol}//${h}:8000`;
  }
  return env || "http://localhost:4000";
}

/** One shared socket per tab. Always reads the latest access token when (re)connecting. */
export function getSocket(): Socket {
  if (socket) return socket;
  const s = io(apiUrl(), {
    auth: (cb) => cb({ token: typeof window !== "undefined" ? localStorage.getItem("accessToken") : null }),
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  });
  // The access token lasts 15 minutes. If the server drops us because it expired,
  // refresh it (any authenticated call does that) and reconnect.
  s.on("disconnect", async (reason) => {
    if (reason !== "io server disconnect") return;
    try {
      const { authFetch } = await import("./api");
      await authFetch("/users/me");
    } catch { /* ignore */ }
    if (socket === s) s.connect();
  });
  socket = s;
  return s;
}

/** Call on logout so the next user in this tab never inherits this user's connection. */
export function disconnectSocket() {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
}
