"use client";

import { useEffect } from "react";

/** Opens the print dialog once web fonts are ready, so Arabic renders correctly on the receipt. */
export function AutoPrint() {
  useEffect(() => {
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (!cancelled) window.print();
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
