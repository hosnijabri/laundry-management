"use client";

import { useEffect } from "react";
import { logout } from "@/actions/auth";

const IDLE_MS = 5 * 60_000;

/** Shared devices: sign out after 5 minutes without interaction. */
export function IdleLock() {
  useEffect(() => {
    let timer = setTimeout(lock, IDLE_MS);
    function lock() {
      void logout("locked");
    }
    function reset() {
      clearTimeout(timer);
      timer = setTimeout(lock, IDLE_MS);
    }
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, []);
  return null;
}
