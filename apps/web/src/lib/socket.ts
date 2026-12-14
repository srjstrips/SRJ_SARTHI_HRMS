"use client";
import { io, type Socket } from "socket.io-client";

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (socket && socket.connected) return socket;
  const token =
    typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
  const url =
    (typeof window !== "undefined" && (window as any).__API_URL__) ||
    "http://localhost:4000";
  socket = io(url, {
    auth: { token },
    transports: ["websocket"],
    autoConnect: true,
  });
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
