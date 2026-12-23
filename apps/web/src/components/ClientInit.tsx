"use client";
import { useLayoutEffect } from "react";
import { enforceSessionOnly, getTextScale, setTextScale } from "@/lib/session";

/** Applies the saved text size and drops a "session only" login after the browser was closed. */
export default function ClientInit() {
  useLayoutEffect(() => {
    enforceSessionOnly();
    setTextScale(getTextScale());
  }, []);
  return null;
}
