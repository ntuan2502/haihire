"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DetailTabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

export interface DetailTabsProps<T extends string = string> {
  tabs: ReadonlyArray<DetailTabItem<T>>;
  activeTab: T;
  onSelectTab: (tab: T) => void;
  ariaLabel: string;
  idPrefix: string;
  panelIdSegment?: "tabpanel" | "panel";
  wrap?: boolean;
}

/**
 * Shared accessible horizontal tab bar with inline overflow scroll arrows,
 * auto-centering of active tabs, and roving-tabindex keyboard navigation.
 */
export function DetailTabs<T extends string = string>({
  tabs,
  activeTab,
  onSelectTab,
  ariaLabel,
  idPrefix,
  panelIdSegment = "tabpanel",
  wrap = false,
}: DetailTabsProps<T>) {
  const tablistRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [scrollState, setScrollState] = useState({
    canScrollLeft: false,
    canScrollRight: false,
  });

  const updateScrollState = useCallback(() => {
    const el = tablistRef.current;
    if (!el) return;
    const canScrollLeft = el.scrollLeft > 4;
    const canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setScrollState((prev) =>
      prev.canScrollLeft === canScrollLeft &&
      prev.canScrollRight === canScrollRight
        ? prev
        : { canScrollLeft, canScrollRight },
    );
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = tablistRef.current;
    if (!el) return;

    const handleResize = () => updateScrollState();
    window.addEventListener("resize", handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateScrollState);
      observer.observe(el);
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
    };
  }, [updateScrollState]);

  useEffect(() => {
    const activeButton = tabRefs.current.find(
      (btn) => btn?.getAttribute("aria-selected") === "true",
    );
    activeButton?.scrollIntoView?.({
      block: "nearest",
      inline: "nearest",
      behavior: "smooth",
    });
    updateScrollState();
  }, [activeTab, updateScrollState]);

  const scrollTabsBy = (delta: number) => {
    tablistRef.current?.scrollBy?.({ left: delta, behavior: "smooth" });
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex === null) return;

    event.preventDefault();
    const targetTab = tabs[nextIndex];
    onSelectTab(targetTab.id);
    const nextButton = tabRefs.current[nextIndex];
    nextButton?.focus();
    nextButton?.scrollIntoView?.({
      block: "nearest",
      inline: "nearest",
      behavior: "smooth",
    });
  };

  return (
    <div className="flex items-stretch border-b border-border">
      {!wrap && scrollState.canScrollLeft && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => scrollTabsBy(-180)}
          className="inline-flex w-7 shrink-0 items-center justify-center border-r border-border/60 text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}

      <div
        ref={tablistRef}
        role="tablist"
        aria-label={ariaLabel}
        onScroll={updateScrollState}
        className={
          wrap
            ? "flex flex-1 min-w-0 flex-wrap items-stretch gap-x-1 gap-y-0.5"
            : "flex flex-1 min-w-0 flex-nowrap items-stretch gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        }
      >
        {tabs.map((tab, index) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`${idPrefix}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${idPrefix}-${panelIdSegment}-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelectTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={cn(
                "inline-flex items-center gap-1.5 border-b-2 px-2.5 sm:px-3 py-2.5 text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                selected
                  ? "border-primary text-foreground font-semibold"
                  : "border-transparent text-muted-foreground font-medium hover:text-foreground hover:border-border",
              )}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={cn(
                    "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1.5 text-xs leading-none font-semibold tabular-nums",
                    selected
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!wrap && scrollState.canScrollRight && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => scrollTabsBy(180)}
          className="inline-flex w-7 shrink-0 items-center justify-center border-l border-border/60 text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
        >
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
