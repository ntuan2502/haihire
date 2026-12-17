"use client";

import type { TimeRangeFilter } from "@haihire/shared";
import { CalendarPlus, Plus, UserPlus } from "lucide-react";
import { AppButton, PageHeader, SegmentedTabs } from "@/components/shared";
import { useI18n } from "@/i18n";

interface DashboardHeaderBarProps {
  canCreateJob: boolean;
  canCreateCandidate: boolean;
  canCreateInterview: boolean;
  timeRange?: TimeRangeFilter;
  onTimeRangeChange?: (range: TimeRangeFilter) => void;
}

export function DashboardHeaderBar({
  canCreateJob,
  canCreateCandidate,
  canCreateInterview,
  timeRange,
  onTimeRangeChange,
}: DashboardHeaderBarProps) {
  const { t } = useI18n();
  const hasQuickActions =
    canCreateJob || canCreateCandidate || canCreateInterview;
  const hasControls =
    Boolean(timeRange && onTimeRangeChange) || hasQuickActions;

  return (
    <PageHeader
      title={t("dashboard.title")}
      actions={
        hasControls ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {timeRange && onTimeRangeChange && (
              <SegmentedTabs<TimeRangeFilter>
                size="sm"
                tabIdPrefix="dashboard-range"
                ariaLabel={t("sourcing.timeRangeLabel")}
                activeTab={timeRange}
                onChange={onTimeRangeChange}
                tabs={[
                  { id: "7d", label: t("sourcing.time7d") },
                  { id: "30d", label: t("sourcing.time30d") },
                  { id: "90d", label: t("sourcing.time90d") },
                  { id: "all", label: t("sourcing.timeAll") },
                ]}
              />
            )}
            {canCreateCandidate && (
              <AppButton
                href="/candidates/new"
                icon={UserPlus}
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
                variant="outline"
                responsiveIconOnly
              >
                {t("dashboard.scheduleNew")}
              </AppButton>
            )}
            {canCreateJob && (
              <AppButton href="/jobs/new" icon={Plus} responsiveIconOnly>
                {t("jobs.createJob")}
              </AppButton>
            )}
          </div>
        ) : undefined
      }
    />
  );
}
