"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Radio } from "lucide-react";
import { Cell, Pie, PieChart } from "recharts";
import {
  CountBadge,
  EmptySectionState,
  SectionCard,
  StatusBadge,
} from "@/components/shared";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { getChannelColor } from "@/components/sourcing/channel-badge";
import { getChannelLabel } from "@/components/sourcing/sourcing-utils";
import { useI18n } from "@/i18n";
import type { SourcingStats, TimeRangeFilter } from "@haihire/shared";

interface DashboardSourcingChannelsProps {
  stats?: SourcingStats;
  isLoading?: boolean;
  days?: number;
  timeRange?: TimeRangeFilter;
}

const CHART_PALETTE = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

export function DashboardSourcingChannels({
  stats,
  isLoading = false,
  days,
  timeRange,
}: DashboardSourcingChannelsProps) {
  const { t } = useI18n();

  const resolvedDays =
    days ?? (timeRange === "7d" ? 7 : timeRange === "90d" ? 90 : 30);
  const isAllTime = timeRange === "all" && days === undefined;

  const sortedChannels = useMemo(
    () =>
      [...(stats?.channelBreakdown ?? [])].sort((a, b) => b.count - a.count),
    [stats?.channelBreakdown],
  );
  const topChannels = sortedChannels.slice(0, 5);
  const otherChannels = sortedChannels.slice(5);
  const otherCount = otherChannels.reduce((sum, item) => sum + item.count, 0);
  const totalSourcingApps = stats?.totalApplications ?? 0;
  const otherPercentage =
    totalSourcingApps > 0
      ? Math.round((otherCount / totalSourcingApps) * 100)
      : 0;
  const attributionRate = stats ? Math.round(stats.attributionRate) : 0;

  const conversionByChannel = useMemo(() => {
    const map = new Map<string, { hired: number; hireRate: number }>();
    for (const item of stats?.conversionBySource ?? []) {
      map.set(item.source, {
        hired: item.hired,
        hireRate: Math.round(item.hireRate),
      });
    }
    return map;
  }, [stats?.conversionBySource]);

  const { donutData, chartConfig } = useMemo(() => {
    const slices: Array<{
      key: string;
      name: string;
      value: number;
      fill: string;
    }> = [];
    const config: ChartConfig = {};

    topChannels.forEach((item, idx) => {
      const label = getChannelLabel(t, item.channel);
      const color = CHART_PALETTE[idx % CHART_PALETTE.length];
      slices.push({
        key: item.channel,
        name: label,
        value: item.count,
        fill: color,
      });
      config[item.channel] = { label, color };
    });

    if (otherCount > 0) {
      const otherLabel = t("dashboard.sourcingOtherChannels", {
        count: otherChannels.length,
      });
      slices.push({
        key: "OTHER_AGGREGATED",
        name: otherLabel,
        value: otherCount,
        fill: "var(--muted-foreground)",
      });
      config.OTHER_AGGREGATED = {
        label: otherLabel,
        color: "var(--muted-foreground)",
      };
    }

    return { donutData: slices, chartConfig: config };
  }, [topChannels, otherCount, otherChannels.length, t]);

  const headerTitle = isAllTime
    ? t("dashboard.sourcingTitleAll")
    : t("dashboard.sourcingTitle", { days: resolvedDays });
  const emptyTitle = isAllTime
    ? t("dashboard.sourcingEmptyAll")
    : t("dashboard.sourcingEmpty", { days: resolvedDays });
  const viewAllHref = timeRange
    ? `/source-tracking?timeRange=${timeRange}`
    : "/source-tracking";

  return (
    <SectionCard padding="sm" className="flex flex-col sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pb-3 border-b border-border">
        <div className="order-1 flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
          <Radio
            className="h-4 w-4 text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <h2 className="text-sm font-bold text-foreground truncate">
            {headerTitle}
          </h2>
          {!isLoading && totalSourcingApps > 0 && (
            <CountBadge
              count={totalSourcingApps}
              size="sm"
              className="border border-border"
            />
          )}
        </div>
        {!isLoading && stats && totalSourcingApps > 0 && (
          <div className="order-3 basis-full sm:order-2 sm:basis-auto">
            <StatusBadge tone="primary" className="tabular-nums">
              {t("dashboard.sourcingTrackedRate", { rate: attributionRate })}
            </StatusBadge>
          </div>
        )}
        <Link
          href={viewAllHref}
          title={t("common.viewAll")}
          className="order-2 ml-auto sm:order-3 text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 transition-colors shrink-0 p-1 -mr-1 sm:p-0 sm:mr-0"
        >
          <span className="sr-only sm:not-sr-only">{t("common.viewAll")}</span>
          <ArrowRight
            className="h-3.5 w-3.5 sm:h-3 sm:w-3"
            aria-hidden="true"
          />
        </Link>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-4 py-1">
          <Skeleton className="h-[140px] w-[140px] rounded-full mx-auto" />
          {[1, 2, 3].map((item) => (
            <div key={item} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3.5 w-14" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : topChannels.length === 0 ? (
        <EmptySectionState
          icon={Radio}
          title={emptyTitle}
          className="flex-1 min-h-[220px]"
        />
      ) : (
        <div className="space-y-3">
          {/* Donut Summary Visualization */}
          <div className="relative mx-auto w-full max-w-[200px]">
            <ChartContainer
              config={chartConfig}
              className="h-[152px] w-full aspect-auto"
            >
              <PieChart>
                <ChartTooltip
                  cursor={false}
                  content={<ChartTooltipContent hideLabel />}
                />
                <Pie
                  data={donutData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={44}
                  outerRadius={66}
                  paddingAngle={2}
                  strokeWidth={2}
                >
                  {donutData.map((entry) => (
                    <Cell key={entry.key} fill={entry.fill} />
                  ))}
                </Pie>
              </PieChart>
            </ChartContainer>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"
            >
              <span className="text-base font-bold font-mono tabular-nums text-foreground leading-none">
                {attributionRate}%
              </span>
              <span className="text-xs text-muted-foreground mt-0.5">
                {t("dashboard.sourcingTrackedLabel")}
              </span>
            </div>
          </div>

          {/* Ranked Channels + Conversion Hire Rate */}
          <div className="space-y-2.5">
            {topChannels.map((item, idx) => {
              const channelName = getChannelLabel(t, item.channel);
              const dotColor = getChannelColor(item.channel);
              const conv = conversionByChannel.get(item.channel);
              const barWidth =
                item.count > 0
                  ? Math.min(100, Math.max(item.percentage, 3))
                  : 0;

              return (
                <Link
                  key={item.channel}
                  href={`/source-tracking?tab=attribution&source=${item.channel}${timeRange ? `&timeRange=${timeRange}` : ""}`}
                  className="block group space-y-1 rounded-lg p-1 -mx-1 hover:bg-accent/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            CHART_PALETTE[idx % CHART_PALETTE.length],
                        }}
                      />
                      <span className="font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                        {channelName}
                      </span>
                      {conv && conv.hired > 0 && (
                        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">
                          {t("dashboard.sourcingHireRate", {
                            rate: conv.hireRate,
                          })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground shrink-0 tabular-nums">
                      <span>{item.percentage}%</span>
                      <span className="font-bold font-mono text-foreground min-w-[24px] text-right">
                        {item.count}
                      </span>
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full ${dotColor}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </Link>
              );
            })}
            {otherCount > 0 && (
              <Link
                href={`/source-tracking?tab=attribution${timeRange ? `&timeRange=${timeRange}` : ""}`}
                className="pt-2 border-t border-border/60 flex items-center justify-between gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <span className="truncate">
                  {t("dashboard.sourcingOtherChannels", {
                    count: otherChannels.length,
                  })}
                </span>
                <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                  <span>{otherPercentage}%</span>
                  <span className="font-mono font-semibold min-w-[24px] text-right">
                    {otherCount}
                  </span>
                </div>
              </Link>
            )}
          </div>
        </div>
      )}
    </SectionCard>
  );
}
