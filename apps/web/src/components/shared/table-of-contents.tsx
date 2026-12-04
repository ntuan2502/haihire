"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { cn } from "cn";

export interface ScrollToElementOptions {
  /** Pixels to keep above the target element so fixed/sticky headers do not cover it. */
  offsetPx?: number;
  /** Override smooth/auto scroll behavior; defaults to "smooth" unless reduced motion is enabled. */
  behavior?: ScrollBehavior;
  /** Update window.location.hash via history.replaceState without jumping (default true). */
  updateHash?: boolean;
  /** Move keyboard focus to target element without extra scrolling (default true). */
  focusTarget?: boolean;
}

export interface UseScrollSpyOptions {
  /** Viewport Y threshold (px) under which a section becomes active (default 128). */
  activeOffsetPx?: number;
  /** Pixels above target section when scrolling smoothly on click (default 96). */
  scrollOffsetPx?: number;
  /** Distance (px) from bottom of page to force-activate the last section (default 48). */
  nearBottomThresholdPx?: number;
  /** Duration (ms) to ignore scroll-spy events during programmatic smooth scroll (default 700). */
  smoothScrollLockMs?: number;
  /** Update window.location.hash via history.replaceState on click (default true). */
  updateHash?: boolean;
  /** Move keyboard focus to target section on programmatic navigation (default true). */
  focusTarget?: boolean;
}

export interface TableOfContentsItem {
  id: string;
  label: string;
}

export interface TableOfContentsProps {
  items: readonly TableOfContentsItem[];
  title?: string;
  ariaLabel: string;
  activeOffsetPx?: number;
  scrollOffsetPx?: number;
  sticky?: boolean;
  className?: string;
  onItemClick?: (id: string) => void;
}

const DEFAULT_ACTIVE_OFFSET_PX = 128;
const DEFAULT_SCROLL_OFFSET_PX = 96;
const DEFAULT_NEAR_BOTTOM_THRESHOLD_PX = 48;
const DEFAULT_SMOOTH_SCROLL_LOCK_MS = 700;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Smoothly scrolls to a DOM element by ID while offsetting for sticky headers
 * and respecting the user's `prefers-reduced-motion` preference.
 */
export function scrollToElementById(
  id: string,
  options?: ScrollToElementOptions,
): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return false;
  }

  const el = document.getElementById(id);
  if (!el) return false;

  const offsetPx = options?.offsetPx ?? DEFAULT_SCROLL_OFFSET_PX;
  const resolvedBehavior: ScrollBehavior =
    options?.behavior ?? (prefersReducedMotion() ? "auto" : "smooth");

  const targetTop = Math.max(
    0,
    Math.round(el.getBoundingClientRect().top + window.scrollY - offsetPx),
  );

  if (typeof window.scrollTo === "function") {
    window.scrollTo({ top: targetTop, behavior: resolvedBehavior });
  } else if (typeof el.scrollIntoView === "function") {
    el.scrollIntoView({ behavior: resolvedBehavior, block: "start" });
  }

  if (options?.updateHash !== false) {
    window.history.replaceState(null, "", `#${id}`);
  }

  if (options?.focusTarget !== false && typeof el.focus === "function") {
    const hadTabIndex = el.hasAttribute("tabindex");
    if (!hadTabIndex) {
      el.setAttribute("tabindex", "-1");
      el.addEventListener(
        "blur",
        () => {
          el.removeAttribute("tabindex");
        },
        { once: true },
      );
    }
    el.focus({ preventScroll: true });
  }

  return true;
}

/**
 * Tracks the currently visible section heading on scroll and provides a
 * flicker-free `scrollToSection` helper for anchor navigation.
 */
export function useScrollSpy(
  sectionIds: readonly string[],
  options?: UseScrollSpyOptions,
) {
  const activeOffsetPx = options?.activeOffsetPx ?? DEFAULT_ACTIVE_OFFSET_PX;
  const scrollOffsetPx = options?.scrollOffsetPx ?? DEFAULT_SCROLL_OFFSET_PX;
  const nearBottomThresholdPx =
    options?.nearBottomThresholdPx ?? DEFAULT_NEAR_BOTTOM_THRESHOLD_PX;
  const smoothScrollLockMs =
    options?.smoothScrollLockMs ?? DEFAULT_SMOOTH_SCROLL_LOCK_MS;
  const updateHash = options?.updateHash ?? true;
  const focusTarget = options?.focusTarget ?? true;

  const idsKey = sectionIds.join("\0");
  const stableIds = useMemo(() => (idsKey ? idsKey.split("\0") : []), [idsKey]);

  const [activeId, setActiveId] = useState<string>(stableIds[0] ?? "");
  const effectiveActiveId = stableIds.includes(activeId)
    ? activeId
    : (stableIds[0] ?? "");

  const isProgrammaticScrollRef = useRef(false);
  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const unlockProgrammaticScroll = useCallback(() => {
    if (unlockTimerRef.current !== null) {
      clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
    isProgrammaticScrollRef.current = false;
  }, []);

  const scrollToSection = useCallback(
    (id: string) => {
      setActiveId(id);
      const reduceMotion = prefersReducedMotion();
      const scrolled = scrollToElementById(id, {
        offsetPx: scrollOffsetPx,
        behavior: reduceMotion ? "auto" : "smooth",
        updateHash,
        focusTarget,
      });

      if (scrolled && !reduceMotion && smoothScrollLockMs > 0) {
        if (unlockTimerRef.current !== null) {
          clearTimeout(unlockTimerRef.current);
        }
        isProgrammaticScrollRef.current = true;
        unlockTimerRef.current = setTimeout(() => {
          isProgrammaticScrollRef.current = false;
          unlockTimerRef.current = null;
        }, smoothScrollLockMs);
      } else {
        unlockProgrammaticScroll();
      }
    },
    [
      focusTarget,
      scrollOffsetPx,
      smoothScrollLockMs,
      unlockProgrammaticScroll,
      updateHash,
    ],
  );

  useEffect(() => {
    if (stableIds.length === 0) return;

    let frameId: number | null = null;

    const computeActiveSection = () => {
      frameId = null;

      if (isProgrammaticScrollRef.current) return;

      const nearBottom =
        window.innerHeight > 0 &&
        document.documentElement.scrollHeight > window.innerHeight &&
        window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - nearBottomThresholdPx;

      if (nearBottom) {
        setActiveId(stableIds[stableIds.length - 1]);
        return;
      }

      let currentId = stableIds[0];
      for (const id of stableIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= activeOffsetPx) {
          currentId = id;
        }
      }
      setActiveId(currentId);
    };

    const runFrame = (task: () => void) => {
      if (frameId !== null) return;
      let completedSync = false;
      const queuedId = window.requestAnimationFrame(() => {
        completedSync = true;
        frameId = null;
        task();
      });
      if (!completedSync) {
        frameId = queuedId;
      }
    };

    const scheduleUpdate = () => {
      runFrame(computeActiveSection);
    };

    const handleScrollEnd = () => {
      unlockProgrammaticScroll();
      scheduleUpdate();
    };

    const handleUserInterrupt = () => {
      if (isProgrammaticScrollRef.current) {
        unlockProgrammaticScroll();
      }
    };

    const syncFromHash = () => {
      const hashId = window.location.hash.replace(/^#/, "");
      if (hashId && stableIds.includes(hashId)) {
        setActiveId(hashId);
      } else {
        scheduleUpdate();
      }
    };

    if (window.location.hash) {
      const initialHash = window.location.hash.replace(/^#/, "");
      if (stableIds.includes(initialHash)) {
        runFrame(() => setActiveId(initialHash));
      } else {
        scheduleUpdate();
      }
    } else {
      scheduleUpdate();
    }

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    window.addEventListener("hashchange", syncFromHash);
    window.addEventListener("scrollend", handleScrollEnd, { passive: true });
    window.addEventListener("wheel", handleUserInterrupt, { passive: true });
    window.addEventListener("touchstart", handleUserInterrupt, {
      passive: true,
    });

    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("hashchange", syncFromHash);
      window.removeEventListener("scrollend", handleScrollEnd);
      window.removeEventListener("wheel", handleUserInterrupt);
      window.removeEventListener("touchstart", handleUserInterrupt);
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
      unlockProgrammaticScroll();
    };
  }, [
    activeOffsetPx,
    nearBottomThresholdPx,
    stableIds,
    unlockProgrammaticScroll,
  ]);

  return {
    activeId: effectiveActiveId,
    scrollToSection,
  };
}

/**
 * Reusable sticky Table of Contents with smooth scrolling and Scroll-Spy highlighting.
 */
export function TableOfContents({
  items,
  title,
  ariaLabel,
  activeOffsetPx,
  scrollOffsetPx,
  sticky = true,
  className,
  onItemClick,
}: TableOfContentsProps) {
  const sectionIds = useMemo(() => items.map((item) => item.id), [items]);
  const { activeId, scrollToSection } = useScrollSpy(sectionIds, {
    activeOffsetPx,
    scrollOffsetPx,
  });

  if (items.length === 0) return null;

  const handleLinkClick = (
    event: MouseEvent<HTMLAnchorElement>,
    id: string,
  ) => {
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

    event.preventDefault();
    scrollToSection(id);
    onItemClick?.(id);
  };

  return (
    <aside
      className={cn(
        "rounded-xl border border-border bg-card p-4",
        sticky && "lg:sticky lg:top-24",
        className,
      )}
    >
      {title && (
        <h2 className="text-xs font-semibold text-foreground mb-3">{title}</h2>
      )}
      <nav aria-label={ariaLabel}>
        <ul className="space-y-1 text-xs">
          {items.map((item) => {
            const isActive = item.id === activeId;
            return (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  aria-current={isActive ? "location" : undefined}
                  onClick={(event) => handleLinkClick(event, item.id)}
                  className={cn(
                    "block rounded-r-md border-l-2 px-2.5 py-1.5 transition-colors leading-snug focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "border-primary bg-accent text-foreground font-medium"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/70",
                  )}
                >
                  {item.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
