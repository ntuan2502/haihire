"use client";

import { useI18n } from "@/i18n";
import { CalendarPlus } from "lucide-react";
import { AppButton, PageHeader } from "@/components/shared";

export interface InterviewsHeaderProps {
  totalCount?: number;
  canEdit: boolean;
  onOpenScheduleModal: () => void;
}

export function InterviewsHeader({
  totalCount,
  canEdit,
  onOpenScheduleModal,
}: InterviewsHeaderProps) {
  const { t } = useI18n();

  return (
    <PageHeader
      title={t("interviews.title")}
      badge={totalCount}
      actions={
        canEdit ? (
          <AppButton
            type="button"
            icon={CalendarPlus}
            size="sm"
            responsiveIconOnly
            onClick={onOpenScheduleModal}
            className="shrink-0"
          >
            {t("interviews.scheduleNew")}
          </AppButton>
        ) : undefined
      }
    />
  );
}
