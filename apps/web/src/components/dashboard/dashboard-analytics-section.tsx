"use client";

import type {
  ApplicationStats,
  SourcingStats,
  TimeRangeFilter,
} from "@haihire/shared";
import { cn } from "cn";
import { TimeRangeSelect } from "@/components/sourcing";
import { useI18n } from "@/i18n";
import { DashboardFunnel } from "./dashboard-funnel";
import { DashboardSourcingChannels } from "./dashboard-sourcing-channels";
import { DashboardTrendChart } from "./dashboard-trend-chart";

export interface DashboardAnalyticsSectionProps {
  canViewApplications: boolean;
  canViewSourcing: boolean;
  timeRange: TimeRangeFilter;
  onTimeRangeChange: (next: TimeRangeFilter) => void;
  periodStats?: ApplicationStats;
  periodStatsLoading: boolean;
  funnelLoading: boolean;
  sourcingStats?: SourcingStats;
  sourcingLoading: boolean;
}

export function DashboardAnalyticsSection({
  canViewApplications,
  canViewSourcing,
  timeRange,
  onTimeRangeChange,
  periodStats,
  periodStatsLoading,
  funnelLoading,
  sourcingStats,
  sourcingLoading,
}: DashboardAnalyticsSectionProps) {
  const { t } = useI18n();

  if (!canViewApplications && !canViewSourcing) {
    return null;
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-foreground">
          {t("dashboard.analyticsSectionTitle")}
        </h2>
        <TimeRangeSelect
          id="dashboard-time-range"
          value={timeRange}
          onChange={onTimeRangeChange}
        />
      </div>

      <div
        className={cn(
          "grid gap-4 sm:gap-6 items-stretch",
          canViewApplications && canViewSourcing
            ? "grid-cols-1 xl:grid-cols-12"
            : canViewApplications
              ? "grid-cols-1 xl:grid-cols-2"
              : "grid-cols-1",
        )}
      >
        {canViewApplications && (
          <div
            className={cn(
              "min-w-0 flex",
              canViewSourcing && "xl:col-span-12 2xl:col-span-6",
            )}
          >
            <DashboardTrendChart
              periodTotalApplications={periodStats?.totalApplications}
              dailyTrend={periodStats?.dailyTrend}
              periodComparison={periodStats?.periodComparison}
              isLoading={periodStatsLoading}
            />
          </div>
        )}
        {canViewApplications && (
          <div
            className={cn(
              "min-w-0 flex",
              canViewSourcing && "xl:col-span-6 2xl:col-span-3",
            )}
          >
            <DashboardFunnel stats={periodStats} isLoading={funnelLoading} />
          </div>
        )}
        {canViewSourcing && (
          <div
            className={cn(
              "min-w-0 flex",
              canViewApplications && "xl:col-span-6 2xl:col-span-3",
            )}
          >
            <DashboardSourcingChannels
              stats={sourcingStats}
              isLoading={sourcingLoading}
              timeRange={timeRange}
            />
          </div>
        )}
      </div>
    </section>
  );
}
