"use client";
import { useEffect, useLayoutEffect } from "react";
import { enforceSessionOnly } from "@/lib/session";
import { registerWebPush } from "@/lib/firebase";

/** Drops a "session only" login after the browser was closed, clears any text size saved by the old A-/A+ control, and subscribes the browser to FCM when logged in. */
export default function ClientInit() {
  useLayoutEffect(() => {
    enforceSessionOnly();
    document.documentElement.style.fontSize = "";
  }, []);

  useEffect(() => {
    // Only try to register push when the user is already logged in.
    const token = localStorage.getItem("accessToken");
    if (!token) return;
    registerWebPush().catch(() => {});
  }, []);

  return null;
}
