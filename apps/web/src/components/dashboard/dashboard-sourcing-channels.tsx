"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Radio } from "lucide-react";
import { Cell, Pie, PieChart } from "recharts";
import {
  CountBadge,
  EmptySectionState,
  SectionCard,
} from "@/components/shared";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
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

const NEUTRAL_CHANNEL_COLORS: Record<string, string> = {
  DIRECT: "color-mix(in oklch, var(--muted-foreground) 72%, transparent)",
  OTHER: "color-mix(in oklch, var(--muted-foreground) 45%, transparent)",
};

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

  const colorByChannel = useMemo(() => {
    const map = new Map<string, string>();
    let chromaticIdx = 0;
    for (const item of topChannels) {
      if (item.channel in NEUTRAL_CHANNEL_COLORS) {
        map.set(item.channel, NEUTRAL_CHANNEL_COLORS[item.channel]);
      } else {
        map.set(
          item.channel,
          CHART_PALETTE[chromaticIdx % CHART_PALETTE.length],
        );
        chromaticIdx += 1;
      }
    }
    return map;
  }, [topChannels]);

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
      const color =
        colorByChannel.get(item.channel) ??
        CHART_PALETTE[idx % CHART_PALETTE.length];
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
  }, [topChannels, otherCount, otherChannels.length, colorByChannel, t]);

  const headerTitle = isAllTime
    ? t("dashboard.sourcingTitleAll")
    : t("dashboard.sourcingTitle");
  const emptyTitle = isAllTime
    ? t("dashboard.sourcingEmptyAll")
    : t("dashboard.sourcingEmpty", { days: resolvedDays });
  const viewAllHref = timeRange
    ? `/source-tracking?timeRange=${timeRange}`
    : "/source-tracking";

  return (
    <SectionCard padding="sm" className="h-full flex flex-col sm:p-5 space-y-4">
      {/* Unified 2-row header matching Trend and Funnel cards */}
      <div className="@container space-y-2 pb-3 border-b border-border shrink-0">
        <div className="flex items-center justify-between gap-2 min-h-6">
          <div className="flex items-center gap-2 min-w-0">
            <Radio
              className="h-4 w-4 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <h3 className="text-sm font-bold text-foreground truncate">
              {headerTitle}
            </h3>
            {!isLoading && totalSourcingApps > 0 && (
              <CountBadge
                count={totalSourcingApps}
                size="sm"
                className="border border-border"
              />
            )}
          </div>
          <Link
            href={viewAllHref}
            title={t("common.viewAll")}
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 transition-colors shrink-0 p-1 -mr-1 @[320px]:p-0 @[320px]:mr-0"
          >
            <span className="sr-only @[320px]:not-sr-only">
              {t("common.viewAll")}
            </span>
            <ArrowRight
              className="h-3.5 w-3.5 @[320px]:h-3 @[320px]:w-3"
              aria-hidden="true"
            />
          </Link>
        </div>

        <div className="min-h-6 flex flex-wrap items-center gap-1.5">
          {!isLoading && stats && totalSourcingApps > 0 && (
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {t("dashboard.sourcingTrackedRate", { rate: attributionRate })}
            </span>
          )}
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-4 py-1 flex-1">
          <Skeleton className="h-[150px] w-[150px] rounded-full mx-auto" />
          {[1, 2, 3].map((item) => (
            <div key={item} className="flex items-center justify-between gap-2">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-3.5 w-14" />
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
        <div className="flex-1 flex flex-col justify-between gap-3">
          {/* Donut Summary Visualization (generous inner hole, zero ring/text overlap) */}
          <div className="relative mx-auto w-full max-w-[200px]">
            <ChartContainer
              config={chartConfig}
              className="h-[156px] w-full aspect-auto"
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
                  innerRadius={48}
                  outerRadius={68}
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
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6"
            >
              <span className="text-base font-bold font-mono tabular-nums text-foreground leading-none">
                {attributionRate}%
              </span>
              <span className="text-xs text-muted-foreground mt-1 leading-tight">
                {t("dashboard.sourcingTrackedLabel")}
              </span>
            </div>
          </div>

          {/* Ranked Channel Legend (1:1 color sync with Donut slices, zero redundant bars) */}
          <div className="divide-y divide-border/60">
            {topChannels.map((item, idx) => {
              const channelName = getChannelLabel(t, item.channel);
              const sliceColor =
                colorByChannel.get(item.channel) ??
                CHART_PALETTE[idx % CHART_PALETTE.length];
              const conv = conversionByChannel.get(item.channel);

              return (
                <Link
                  key={item.channel}
                  href={`/source-tracking?tab=attribution&source=${item.channel}${timeRange ? `&timeRange=${timeRange}` : ""}`}
                  className="flex items-center justify-between gap-2 py-1.5 px-1 -mx-1 rounded-md hover:bg-accent/40 transition-colors text-xs group"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: sliceColor }}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-foreground group-hover:text-primary transition-colors truncate">
                      {channelName}
                    </span>
                    {conv && conv.hired > 0 && (
                      <>
                        <span
                          className="text-muted-foreground/50 shrink-0"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">
                          {t("dashboard.sourcingHireRate", {
                            rate: conv.hireRate,
                          })}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground shrink-0 tabular-nums">
                    <span>{item.percentage}%</span>
                    <span className="font-semibold font-mono text-foreground min-w-[20px] text-right">
                      {item.count}
                    </span>
                  </div>
                </Link>
              );
            })}
            {otherCount > 0 && (
              <Link
                href={`/source-tracking?tab=attribution${timeRange ? `&timeRange=${timeRange}` : ""}`}
                className="flex items-center justify-between gap-2 pt-2.5 pb-0.5 px-1 -mx-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 bg-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {t("dashboard.sourcingOtherChannels", {
                      count: otherChannels.length,
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  <span>{otherPercentage}%</span>
                  <span className="font-mono font-semibold text-foreground min-w-[20px] text-right">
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
