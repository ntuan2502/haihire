"use client";

import { CalendarPlus, Plus, UserPlus } from "lucide-react";
import { AppButton, PageHeader } from "@/components/shared";
import { useI18n } from "@/i18n";

interface DashboardHeaderBarProps {
  canCreateJob: boolean;
  canCreateCandidate: boolean;
  canCreateInterview: boolean;
}

export function DashboardHeaderBar({
  canCreateJob,
  canCreateCandidate,
  canCreateInterview,
}: DashboardHeaderBarProps) {
  const { t } = useI18n();
  const hasQuickActions =
    canCreateJob || canCreateCandidate || canCreateInterview;

  return (
    <PageHeader
      title={t("dashboard.title")}
      actions={
        hasQuickActions ? (
          <>
            {canCreateCandidate && (
              <AppButton
                href="/candidates/new"
                icon={UserPlus}
                size="sm"
                variant="outline"
                responsiveIconOnly
              >
                {t("dashboard.addCandidate")}
              </AppButton>
            )}
            {canCreateInterview && (
              <AppButton
                href="/interviews"
                icon={CalendarPlus}
                size="sm"
                variant="outline"
                responsiveIconOnly
              >
                {t("dashboard.scheduleNew")}
              </AppButton>
            )}
            {canCreateJob && (
              <AppButton
                href="/jobs/new"
                icon={Plus}
                size="sm"
                responsiveIconOnly
              >
                {t("jobs.createJob")}
              </AppButton>
            )}
          </>
        ) : undefined
      }
    />
  );
}
