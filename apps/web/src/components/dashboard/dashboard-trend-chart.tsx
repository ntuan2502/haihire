"use client";

import { useMemo } from "react";
import type {
  ApplicationDailyTrendPoint,
  ApplicationPeriodComparison,
} from "@haihire/shared";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Clock, TrendingUp } from "lucide-react";
import {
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
import { useI18n } from "@/i18n";

interface DashboardTrendChartProps {
  periodTotalApplications?: number;
  dailyTrend?: ApplicationDailyTrendPoint[];
  periodComparison?: ApplicationPeriodComparison;
  isLoading?: boolean;
}

function formatAxisDate(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

function aggregateTrendForChart(
  points: ApplicationDailyTrendPoint[],
): Array<ApplicationDailyTrendPoint & { shortDate: string }> {
  if (points.length <= 14) {
    return points.map((p) => ({ ...p, shortDate: formatAxisDate(p.date) }));
  }

  // Group multi-week ranges into ~9-12 buckets with sturdy bars and readable ticks
  const bucketSize = points.length <= 35 ? 3 : 10;
  const result: Array<ApplicationDailyTrendPoint & { shortDate: string }> = [];

  for (let i = 0; i < points.length; i += bucketSize) {
    const slice = points.slice(i, i + bucketSize);
    const first = slice[0];
    result.push({
      date: first.date,
      shortDate: formatAxisDate(first.date),
      applications: slice.reduce((s, p) => s + p.applications, 0),
      interviews: slice.reduce((s, p) => s + p.interviews, 0),
      hired: slice.reduce((s, p) => s + p.hired, 0),
    });
  }

  return result;
}

export function DashboardTrendChart({
  periodTotalApplications,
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
    () => aggregateTrendForChart(dailyTrend),
    [dailyTrend],
  );

  const seriesTotals = useMemo(
    () =>
      dailyTrend.reduce(
        (acc, pt) => ({
          applications: acc.applications + pt.applications,
          interviews: acc.interviews + pt.interviews,
          hired: acc.hired + pt.hired,
        }),
        { applications: 0, interviews: 0, hired: 0 },
      ),
    [dailyTrend],
  );

  const hasActivity = chartData.some((pt) => pt.applications > 0);
  const deltaPercent = periodComparison?.deltaPercent ?? null;
  const avgTimeToHireDays = periodComparison?.avgTimeToHireDays ?? null;

  return (
    <SectionCard padding="sm" className="h-full flex flex-col sm:p-5 space-y-4">
      {/* Unified 2-row header matching Funnel and Sourcing cards */}
      <div className="space-y-2 pb-3 border-b border-border shrink-0">
        <div className="flex items-center justify-between gap-2 min-h-6">
          <div className="flex items-center gap-2 min-w-0">
            <TrendingUp
              className="h-4 w-4 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <h3 className="text-sm font-bold text-foreground truncate">
              {t("dashboard.trendTitle")}
            </h3>
          </div>
        </div>

        <div className="min-h-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {!isLoading && periodTotalApplications !== undefined && (
            <span className="font-semibold text-foreground tabular-nums">
              {t("dashboard.pipelineApplicationsCount", {
                count: periodTotalApplications,
              })}
            </span>
          )}
          {!isLoading && deltaPercent !== null && (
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
          {!isLoading && avgTimeToHireDays !== null && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{t("dashboard.avgTimeToHire")}</span>
              <span className="font-semibold text-foreground">
                {avgTimeToHireDays < 1
                  ? t("dashboard.avgTimeToHireUnderOneDay", { days: 1 })
                  : t("dashboard.avgTimeToHireDays", {
                      days: avgTimeToHireDays,
                    })}
              </span>
            </span>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3 py-2 flex-1">
          <Skeleton className="h-[260px] w-full rounded-lg" />
          <div className="flex justify-center gap-4">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
      ) : !hasActivity ? (
        <EmptySectionState
          icon={TrendingUp}
          title={t("dashboard.trendEmpty")}
          className="min-h-[260px] flex-1"
        />
      ) : (
        <div className="flex-1 flex flex-col gap-3">
          <div className="relative flex-1 min-h-[240px] sm:min-h-[270px] 2xl:min-h-[300px]">
            <ChartContainer
              config={chartConfig}
              className="absolute inset-0 h-full w-full aspect-auto"
            >
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                barGap={1}
                barCategoryGap="18%"
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="shortDate"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  interval="preserveStartEnd"
                  minTickGap={28}
                  padding={{ left: 10, right: 10 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <ChartTooltip
                  cursor={false}
                  content={<ChartTooltipContent indicator="dot" />}
                />
                <Bar
                  dataKey="applications"
                  fill="var(--color-applications)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={20}
                />
                <Bar
                  dataKey="interviews"
                  fill="var(--color-interviews)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={20}
                />
                <Bar
                  dataKey="hired"
                  fill="var(--color-hired)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={20}
                />
              </BarChart>
            </ChartContainer>
          </div>

          {/* Centered Funnel-ordered Legend & Period Totals Strip */}
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 pt-2.5 border-t border-border/60 text-xs text-muted-foreground shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-xs shrink-0 bg-[var(--chart-1)]"
                aria-hidden="true"
              />
              <span>{t("dashboard.trendApplications")}</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {seriesTotals.applications}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-xs shrink-0 bg-[var(--chart-3)]"
                aria-hidden="true"
              />
              <span>{t("dashboard.trendInterviewed")}</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {seriesTotals.interviews}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-xs shrink-0 bg-[var(--chart-2)]"
                aria-hidden="true"
              />
              <span>{t("dashboard.trendHired")}</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {seriesTotals.hired}
              </span>
            </span>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
