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
 * ResizeObserver, MutationObserver, and window resize listeners so lazily
 * mounted bars and dynamic label/count updates stay synchronized.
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

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(updateScrollState);
      resizeObserver.observe(node);
    }

    let mutationObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== "undefined") {
      mutationObserver = new MutationObserver(updateScrollState);
      mutationObserver.observe(node, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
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
