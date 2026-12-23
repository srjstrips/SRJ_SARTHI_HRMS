"use client";
import { useLayoutEffect } from "react";
import { enforceSessionOnly } from "@/lib/session";

/** Drops a "session only" login after the browser was closed, and clears any text size saved by the old A-/A+ control. */
export default function ClientInit() {
  useLayoutEffect(() => {
    enforceSessionOnly();
    document.documentElement.style.fontSize = "";
  }, []);
  return null;
}
