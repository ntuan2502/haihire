"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SCROLL_EDGE_THRESHOLD_PX = 4;

export interface HorizontalScrollState<T extends HTMLElement> {
  ref: (node: T | null) => void;
  canScrollLeft: boolean;
  canScrollRight: boolean;
  updateScrollState: () => void;
  scrollBy: (deltaX: number) => void;
}

/**
 * Tracks horizontal overflow edges of a scrollable container via callback ref,
 * ResizeObserver, and window resize listeners so lazily mounted bars update too.
 */
export function useHorizontalScroll<
  T extends HTMLElement,
>(): HorizontalScrollState<T> {
  const nodeRef = useRef<T | null>(null);
  const [node, setNode] = useState<T | null>(null);
  const [edges, setEdges] = useState({
    canScrollLeft: false,
    canScrollRight: false,
  });

  const updateScrollState = useCallback(() => {
    const el = nodeRef.current;
    if (!el) return;
    const canScrollLeft = el.scrollLeft > SCROLL_EDGE_THRESHOLD_PX;
    const canScrollRight =
      el.scrollLeft + el.clientWidth <
      el.scrollWidth - SCROLL_EDGE_THRESHOLD_PX;
    setEdges((prev) =>
      prev.canScrollLeft === canScrollLeft &&
      prev.canScrollRight === canScrollRight
        ? prev
        : { canScrollLeft, canScrollRight },
    );
  }, []);

  const ref = useCallback((el: T | null) => {
    nodeRef.current = el;
    setNode(el);
  }, []);

  useEffect(() => {
    if (!node) return;
    updateScrollState();

    const handleResize = () => updateScrollState();
    window.addEventListener("resize", handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateScrollState);
      observer.observe(node);
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
    };
  }, [node, updateScrollState]);

  const scrollBy = useCallback((deltaX: number) => {
    nodeRef.current?.scrollBy?.({ left: deltaX, behavior: "smooth" });
  }, []);

  return {
    ref,
    canScrollLeft: edges.canScrollLeft,
    canScrollRight: edges.canScrollRight,
    updateScrollState,
    scrollBy,
  };
}
