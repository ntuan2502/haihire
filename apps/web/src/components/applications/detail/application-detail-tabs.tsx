"use client";

import { useRef, type KeyboardEvent } from "react";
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
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={t("applications.applicationDetail")}
      className="flex flex-nowrap items-stretch gap-1 border-b border-border overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              "-mb-px inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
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
  );
}
