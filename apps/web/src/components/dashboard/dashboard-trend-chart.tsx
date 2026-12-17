"use client";

import { useMemo } from "react";
import type {
  ApplicationDailyTrendPoint,
  ApplicationPeriodComparison,
} from "@haihire/shared";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Clock, TrendingUp } from "lucide-react";
import {
  EmptySectionState,
  SectionCard,
  StatusBadge,
} from "@/components/shared";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/i18n";

interface DashboardTrendChartProps {
  dailyTrend?: ApplicationDailyTrendPoint[];
  periodComparison?: ApplicationPeriodComparison;
  isLoading?: boolean;
}

function formatAxisDate(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

export function DashboardTrendChart({
  dailyTrend = [],
  periodComparison,
  isLoading = false,
}: DashboardTrendChartProps) {
  const { t } = useI18n();

  const chartConfig = useMemo<ChartConfig>(
    () => ({
      applications: {
        label: t("dashboard.trendApplications"),
        color: "var(--chart-1)",
      },
      interviews: {
        label: t("dashboard.trendInterviewed"),
        color: "var(--chart-3)",
      },
      hired: {
        label: t("dashboard.trendHired"),
        color: "var(--chart-2)",
      },
    }),
    [t],
  );

  const chartData = useMemo(
    () =>
      dailyTrend.map((point) => ({
        ...point,
        shortDate: formatAxisDate(point.date),
      })),
    [dailyTrend],
  );

  const hasActivity = chartData.some((pt) => pt.applications > 0);
  const deltaPercent = periodComparison?.deltaPercent ?? null;
  const avgTimeToHireDays = periodComparison?.avgTimeToHireDays ?? null;

  return (
    <SectionCard padding="sm" className="flex flex-col sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
        <div className="flex items-center gap-2 min-w-0">
          <TrendingUp
            className="h-4 w-4 text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <h2 className="text-sm font-bold text-foreground truncate">
            {t("dashboard.trendTitle")}
          </h2>
        </div>

        {!isLoading && (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {deltaPercent !== null && (
              <StatusBadge
                tone={
                  deltaPercent > 0
                    ? "success"
                    : deltaPercent < 0
                      ? "danger"
                      : "neutral"
                }
                className="tabular-nums"
              >
                {t("dashboard.trendVsPrevious", {
                  delta: `${deltaPercent > 0 ? "+" : ""}${deltaPercent}%`,
                })}
              </StatusBadge>
            )}
            {avgTimeToHireDays !== null && (
              <StatusBadge tone="neutral" className="gap-1 tabular-nums">
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>
                  {t("dashboard.avgTimeToHire")}:{" "}
                  {t("dashboard.avgTimeToHireDays", {
                    days: avgTimeToHireDays,
                  })}
                </span>
              </StatusBadge>
            )}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3 py-2">
          <Skeleton className="h-[220px] w-full rounded-lg" />
          <div className="flex justify-center gap-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
      ) : !hasActivity ? (
        <EmptySectionState
          icon={TrendingUp}
          title={t("dashboard.trendEmpty")}
          className="flex-1 min-h-[220px]"
        />
      ) : (
        <ChartContainer
          config={chartConfig}
          className="h-[240px] w-full aspect-auto"
        >
          <AreaChart
            data={chartData}
            margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
          >
            <defs>
              <linearGradient
                id="dashboardFillApps"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="5%"
                  stopColor="var(--color-applications)"
                  stopOpacity={0.32}
                />
                <stop
                  offset="95%"
                  stopColor="var(--color-applications)"
                  stopOpacity={0.02}
                />
              </linearGradient>
              <linearGradient
                id="dashboardFillInterviews"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="5%"
                  stopColor="var(--color-interviews)"
                  stopOpacity={0.28}
                />
                <stop
                  offset="95%"
                  stopColor="var(--color-interviews)"
                  stopOpacity={0.02}
                />
              </linearGradient>
              <linearGradient
                id="dashboardFillHired"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="5%"
                  stopColor="var(--color-hired)"
                  stopOpacity={0.32}
                />
                <stop
                  offset="95%"
                  stopColor="var(--color-hired)"
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="shortDate"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={24}
            />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
            <ChartTooltip
              cursor={false}
              content={<ChartTooltipContent indicator="dot" />}
            />
            <Area
              dataKey="applications"
              type="monotone"
              fill="url(#dashboardFillApps)"
              stroke="var(--color-applications)"
              strokeWidth={2}
            />
            <Area
              dataKey="interviews"
              type="monotone"
              fill="url(#dashboardFillInterviews)"
              stroke="var(--color-interviews)"
              strokeWidth={1.75}
            />
            <Area
              dataKey="hired"
              type="monotone"
              fill="url(#dashboardFillHired)"
              stroke="var(--color-hired)"
              strokeWidth={1.75}
            />
            <ChartLegend content={<ChartLegendContent />} />
          </AreaChart>
        </ChartContainer>
      )}
    </SectionCard>
  );
}
