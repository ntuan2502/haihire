"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export const APPLICATION_DETAIL_TABS = [
  "overview",
  "ai-evaluation",
  "application-form",
  "interviews",
  "documents",
  "notes",
  "timeline",
] as const;

export type ApplicationDetailTab = (typeof APPLICATION_DETAIL_TABS)[number];

export interface ApplicationDetailTabsProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  interviewsCount?: number;
  documentsCount: number;
  notesCount?: number;
  idPrefix?: string;
}

/**
 * Shared 7-tab navigation bar used identically across Application Detail,
 * Pipeline Candidate Detail, and Applications Drawer.
 */
export function ApplicationDetailTabs({
  activeTab,
  onSelectTab,
  interviewsCount = 0,
  documentsCount,
  notesCount,
  idPrefix = "application-detail",
}: ApplicationDetailTabsProps) {
  const { t } = useI18n();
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
    const activeIndex = APPLICATION_DETAIL_TABS.indexOf(
      activeTab as ApplicationDetailTab,
    );
    if (activeIndex < 0) return;
    tabRefs.current[activeIndex]?.scrollIntoView?.({
      block: "nearest",
      inline: "nearest",
      behavior: "smooth",
    });
    updateScrollState();
  }, [activeTab, updateScrollState]);

  const scrollTabsBy = (delta: number) => {
    tablistRef.current?.scrollBy?.({ left: delta, behavior: "smooth" });
  };

  const tabs: Array<{ id: string; label: string; count?: number }> = [
    { id: "overview", label: t("applications.tabs.overview") },
    { id: "ai-evaluation", label: t("applications.tabs.aiEvaluation") },
    { id: "application-form", label: t("applications.tabs.applicationForm") },
    {
      id: "interviews",
      label: t("applications.tabs.interviews"),
      count: interviewsCount > 0 ? interviewsCount : undefined,
    },
    {
      id: "documents",
      label: t("applications.tabs.documents"),
      count: documentsCount > 0 ? documentsCount : undefined,
    },
    {
      id: "notes",
      label: t("applications.tabs.notes"),
      count:
        notesCount !== undefined && notesCount > 0 ? notesCount : undefined,
    },
    { id: "timeline", label: t("applications.tabs.timeline") },
  ];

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
    <div className="relative border-b border-border">
      {scrollState.canScrollLeft && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => scrollTabsBy(-180)}
          className="absolute left-0 top-0 bottom-0 z-10 inline-flex w-7 items-center justify-start bg-gradient-to-r from-card via-card/90 to-transparent text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}

      <div
        ref={tablistRef}
        role="tablist"
        aria-label={t("applications.applicationDetail")}
        onScroll={updateScrollState}
        className="flex flex-nowrap items-stretch gap-1 overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              aria-controls={`${idPrefix}-tabpanel-${tab.id}`}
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

      {scrollState.canScrollRight && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => scrollTabsBy(180)}
          className="absolute right-0 top-0 bottom-0 z-10 inline-flex w-7 items-center justify-end bg-gradient-to-l from-card via-card/90 to-transparent text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
