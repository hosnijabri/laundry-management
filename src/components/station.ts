"use client";

import { useSyncExternalStore } from "react";

// Station is remembered per device (spec §7.5). localStorage may be unavailable (private mode): fall back to "ALL".
const KEY = "workshop.station";
const listeners = new Set<() => void>();

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "ALL";
  } catch {
    return "ALL";
  }
}

export function setStation(v: string) {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export function useStation(): string {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => "ALL",
  );
}
