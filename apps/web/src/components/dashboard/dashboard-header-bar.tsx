"use client";

import { CalendarPlus, Plus, UserPlus } from "lucide-react";
import { AppButton } from "@/components/shared";
import { useI18n } from "@/i18n";

interface DashboardHeaderBarProps {
  organizationName?: string | null;
  canCreateJob: boolean;
  canCreateCandidate: boolean;
  canCreateInterview: boolean;
}

export function DashboardHeaderBar({
  organizationName,
  canCreateJob,
  canCreateCandidate,
  canCreateInterview,
}: DashboardHeaderBarProps) {
  const { t } = useI18n();
  const hasQuickActions =
    canCreateJob || canCreateCandidate || canCreateInterview;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
          {t("dashboard.title")}
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground truncate">
          {organizationName
            ? t("dashboard.subtitle", { org: organizationName })
            : t("dashboard.subtitleDefault")}
        </p>
      </div>

      {hasQuickActions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
        </div>
      )}
    </div>
  );
}
