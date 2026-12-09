"use client";

import { useSyncExternalStore } from "react";

const subscribeNoop = () => () => {};

function getClientHost(): string {
  return typeof window !== "undefined" ? window.location.host : "";
}

function getServerHost(): string {
  return "";
}

/**
 * Hydration-safe host resolver. Returns `fallback` during SSR and initial
 * hydration, then switches cleanly to `window.location.host` on the client.
 */
export function useClientHost(fallback = ""): string {
  const host = useSyncExternalStore(
    subscribeNoop,
    getClientHost,
    getServerHost,
  );
  return host || fallback;
}
