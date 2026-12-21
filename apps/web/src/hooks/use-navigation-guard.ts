"use client";

import { useEffect, useRef } from "react";

/**
 * Intercepts clicks on internal anchor links while a form has unsaved edits
 * so callers can display an in-app leave-confirmation dialog before routing.
 */
export function useNavigationGuard(
  enabled: boolean,
  onAttemptNavigate: (href: string) => void,
): void {
  const onAttemptNavigateRef = useRef(onAttemptNavigate);

  useEffect(() => {
    onAttemptNavigateRef.current = onAttemptNavigate;
  });

  useEffect(() => {
    if (
      !enabled ||
      typeof document === "undefined" ||
      typeof window === "undefined"
    ) {
      return;
    }

    const handleDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target instanceof Element ? event.target : null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      if (
        anchor.hasAttribute("download") ||
        (anchor.target && anchor.target !== "_self")
      ) {
        return;
      }

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:") ||
        rawHref.startsWith("javascript:")
      ) {
        return;
      }

      try {
        const targetUrl = new URL(anchor.href, window.location.href);
        if (targetUrl.origin !== window.location.origin) {
          return;
        }
        if (
          targetUrl.pathname === window.location.pathname &&
          targetUrl.search === window.location.search
        ) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
        onAttemptNavigateRef.current(
          `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`,
        );
      } catch {
        // Ignore malformed href values
      }
    };

    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [enabled]);
}
