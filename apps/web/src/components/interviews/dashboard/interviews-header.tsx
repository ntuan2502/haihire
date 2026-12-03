"use client";

import { useI18n } from "@/i18n";
import { CalendarPlus } from "lucide-react";
import { AppButton } from "@/components/shared";
import { PageHeader } from "@/components/shared/page-header";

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
