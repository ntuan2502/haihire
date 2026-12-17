"use client";

import { useEffect, useState } from "react";

const LG_BREAKPOINT = 1024;

/**
 * Returns true while the viewport is narrower than Tailwind's `lg` breakpoint (1024px).
 * Used to switch dense data tables to card layouts when the tablet sidebar remains open.
 */
export function useIsBelowLg(): boolean {
  const [belowLg, setBelowLg] = useState(false);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mql = window.matchMedia(`(max-width: ${LG_BREAKPOINT - 1}px)`);
    const onChange = () => setBelowLg(window.innerWidth < LG_BREAKPOINT);
    mql.addEventListener("change", onChange);
    setBelowLg(window.innerWidth < LG_BREAKPOINT);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return belowLg;
}
