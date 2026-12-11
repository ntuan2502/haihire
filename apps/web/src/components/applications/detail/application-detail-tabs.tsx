"use client";

import { DetailTabs, type DetailTabItem } from "@/components/shared";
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
  formEntriesCount?: number;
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
  formEntriesCount,
  interviewsCount = 0,
  documentsCount,
  notesCount,
  idPrefix = "application-detail",
}: ApplicationDetailTabsProps) {
  const { t } = useI18n();

  const tabs: Array<DetailTabItem<string>> = [
    { id: "overview", label: t("applications.tabs.overview") },
    { id: "ai-evaluation", label: t("applications.tabs.aiEvaluation") },
    {
      id: "application-form",
      label: t("applications.tabs.applicationForm"),
      count:
        formEntriesCount !== undefined && formEntriesCount > 0
          ? formEntriesCount
          : undefined,
    },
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

  return (
    <DetailTabs
      tabs={tabs}
      activeTab={activeTab}
      onSelectTab={onSelectTab}
      ariaLabel={t("applications.applicationDetail")}
      idPrefix={idPrefix}
      panelIdSegment="tabpanel"
    />
  );
}
