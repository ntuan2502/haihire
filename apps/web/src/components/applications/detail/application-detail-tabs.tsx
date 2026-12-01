"use client";

import { useRef, type KeyboardEvent } from "react";
import { useI18n } from "@/i18n";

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

  const tabs = [
    { id: "overview", label: t("applications.tabs.overview") },
    { id: "ai-evaluation", label: t("applications.tabs.aiEvaluation") },
    { id: "application-form", label: t("applications.tabs.applicationForm") },
    {
      id: "interviews",
      label:
        interviewsCount > 0
          ? `${t("applications.tabs.interviews")} (${interviewsCount})`
          : t("applications.tabs.interviews"),
    },
    {
      id: "documents",
      label: `${t("applications.tabs.documents")} (${documentsCount})`,
    },
    {
      id: "notes",
      label:
        notesCount !== undefined && notesCount > 0
          ? `${t("applications.tabs.notes")} (${notesCount})`
          : t("applications.tabs.notes"),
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
      aria-label={t("applications.tabs.overview")}
      className="flex items-center gap-1 border-b border-border overflow-x-auto text-xs font-semibold scrollbar-none"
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
            className={`px-3.5 py-2.5 flex items-center gap-1.5 whitespace-nowrap transition-colors border-b-2 -mb-[1px] cursor-pointer ${
              selected
                ? "border-primary text-primary font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
