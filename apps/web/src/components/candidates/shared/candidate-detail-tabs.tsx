"use client";

import { DetailTabs, type DetailTabItem } from "@/components/shared";
import { useI18n } from "@/i18n";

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

  const tabs: Array<DetailTabItem<CandidateDetailTab>> = [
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

  return (
    <DetailTabs
      tabs={tabs}
      activeTab={activeTab}
      onSelectTab={onSelectTab}
      ariaLabel={t("candidates.candidateDetail")}
      idPrefix={idPrefix}
      panelIdSegment="panel"
      wrap
    />
  );
}
