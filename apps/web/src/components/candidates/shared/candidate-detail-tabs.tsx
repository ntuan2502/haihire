"use client";

import { useRef, type KeyboardEvent } from "react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export const CANDIDATE_DETAIL_TABS = [
  "applications",
  "documents",
  "notes",
  "timeline",
] as const;

export type CandidateDetailTab = (typeof CANDIDATE_DETAIL_TABS)[number];

export interface CandidateDetailTabsProps {
  activeTab: CandidateDetailTab;
  onSelectTab: (tab: CandidateDetailTab) => void;
  applicationsCount: number;
  documentsCount: number;
  notesCount?: number;
  idPrefix?: string;
}

/**
 * Shared 4-tab navigation bar used identically across Candidate Detail
 * and Candidate Drawer with accessible roving-tabindex keyboard support.
 */
export function CandidateDetailTabs({
  activeTab,
  onSelectTab,
  applicationsCount,
  documentsCount,
  notesCount,
  idPrefix = "candidate-detail",
}: CandidateDetailTabsProps) {
  const { t } = useI18n();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const tabs: Array<{
    id: CandidateDetailTab;
    label: string;
    count?: number;
  }> = [
    {
      id: "applications",
      label: t("candidates.applicationsTab"),
      count: applicationsCount > 0 ? applicationsCount : undefined,
    },
    {
      id: "documents",
      label: t("candidates.documentsTab"),
      count: documentsCount > 0 ? documentsCount : undefined,
    },
    {
      id: "notes",
      label: t("candidates.notes"),
      count:
        notesCount !== undefined && notesCount > 0 ? notesCount : undefined,
    },
    {
      id: "timeline",
      label: t("applications.tabs.timeline"),
    },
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
      aria-label={t("candidates.candidateDetail")}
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
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelectTab(tab.id)}
            onKeyDown={(e) => handleTabKeyDown(e, index)}
            className={cn(
              "-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-xs flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset rounded-t",
              selected
                ? "text-foreground border-primary font-semibold"
                : "text-muted-foreground hover:text-foreground border-transparent font-medium",
            )}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={cn(
                  "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1.5 text-xs leading-none font-semibold tabular-nums",
                  selected
                    ? "bg-primary/15 text-primary"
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
