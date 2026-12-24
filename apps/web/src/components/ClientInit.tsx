"use client";
import { useEffect, useLayoutEffect } from "react";
import { enforceSessionOnly } from "@/lib/session";
import { registerWebPush } from "@/lib/firebase";
import { toast } from "@/lib/toast";

/** Drops a "session only" login after the browser was closed, clears any text size saved by the old A-/A+ control, subscribes the browser to FCM when logged in, and shows a one-time "Welcome back" toast right after login. */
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

  useEffect(() => {
    const name = sessionStorage.getItem("welcomeBack");
    if (name === null) return;
    sessionStorage.removeItem("welcomeBack");
    toast.success(name ? `Welcome back, ${name}!` : "Welcome back!");
  }, []);

  return null;
}
