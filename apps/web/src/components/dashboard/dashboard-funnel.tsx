"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, Filter } from "lucide-react";
import {
  EmptySectionState,
  SectionCard,
  StatusBadge,
} from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { usePipelineStages } from "@/lib/stages";
import { useI18n } from "@/i18n";
import type { ApplicationStats } from "@haihire/shared";

interface DashboardFunnelProps {
  stats?: ApplicationStats;
  isLoading?: boolean;
}

export function DashboardFunnel({
  stats,
  isLoading = false,
}: DashboardFunnelProps) {
  const { t } = useI18n();
  const pipelineStages = usePipelineStages();

  const progressiveStages = pipelineStages.filter(
    (stage) => stage.id !== "REJECTED",
  );
  const rejectedStage = pipelineStages.find((stage) => stage.id === "REJECTED");

  const stageCounts = stats?.byStage;
  const totalApplications = stats?.totalApplications ?? 0;

  // Cumulative count of applications that reached at least each stage.
  // Index 0 (APPLIED) equals totalApplications so rejected applications are included.
  const reachedCounts = progressiveStages.map((_, index) => {
    if (index === 0) return totalApplications;
    if (!stageCounts) return 0;
    let sum = 0;
    for (let j = index; j < progressiveStages.length; j += 1) {
      sum += stageCounts[progressiveStages[j].id] ?? 0;
    }
    return sum;
  });

  const maxReached = Math.max(1, totalApplications);
  const hiredCount = stageCounts?.HIRED ?? 0;
  const rejectedCount = stageCounts?.REJECTED ?? 0;
  const hireRate =
    totalApplications > 0
      ? Math.round((hiredCount / totalApplications) * 100)
      : 0;

  // Identify the sharpest stage-to-stage drop-off for actionable insight
  let biggestDrop: {
    from: string;
    to: string;
    dropRate: number;
  } | null = null;
  if (totalApplications > 0) {
    for (let i = 1; i < progressiveStages.length; i += 1) {
      const prev = reachedCounts[i - 1] ?? 0;
      const curr = reachedCounts[i] ?? 0;
      if (prev <= 0) continue;
      const dropRate = Math.round(((prev - curr) / prev) * 100);
      if (dropRate > 0 && (!biggestDrop || dropRate > biggestDrop.dropRate)) {
        biggestDrop = {
          from: progressiveStages[i - 1].label,
          to: progressiveStages[i].label,
          dropRate,
        };
      }
    }
  }

  return (
    <SectionCard padding="sm" className="h-full flex flex-col sm:p-5 space-y-4">
      {/* Unified 2-row header matching Trend and Sourcing cards */}
      <div className="space-y-2 pb-3 border-b border-border shrink-0">
        <div className="flex items-center justify-between gap-2 min-h-6">
          <div className="flex items-center gap-2 min-w-0">
            <Filter
              className="h-4 w-4 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <h3 className="text-sm font-bold text-foreground truncate">
              {t("dashboard.funnelTitle")}
            </h3>
          </div>
          <Link
            href="/applications"
            title={t("common.viewAll")}
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 transition-colors shrink-0 p-1 -mr-1 sm:p-0 sm:mr-0"
          >
            <span className="sr-only sm:not-sr-only">
              {t("common.viewAll")}
            </span>
            <ArrowRight
              className="h-3.5 w-3.5 sm:h-3 sm:w-3"
              aria-hidden="true"
            />
          </Link>
        </div>

        <div className="min-h-6 flex flex-wrap items-center gap-1.5">
          {!isLoading && totalApplications > 0 && (
            <StatusBadge tone="success" className="tabular-nums">
              {t("dashboard.funnelHireRate", { rate: hireRate })}
            </StatusBadge>
          )}
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3 py-1 flex-1">
          {[1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-16" />
              </div>
              <Skeleton className="h-2.5 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : totalApplications === 0 ? (
        <EmptySectionState
          icon={Filter}
          title={t("dashboard.funnelEmpty")}
          className="flex-1 min-h-[220px]"
        />
      ) : (
        <div className="space-y-3 flex-1 flex flex-col justify-between">
          <div className="space-y-2.5">
            {progressiveStages.map((stage, index) => {
              const reached = reachedCounts[index] ?? 0;
              const prevReached =
                index > 0 ? (reachedCounts[index - 1] ?? 0) : 0;
              const conversionRate =
                index > 0 && prevReached > 0
                  ? Math.round((reached / prevReached) * 100)
                  : null;
              const overallPct =
                totalApplications > 0
                  ? Math.round((reached / maxReached) * 100)
                  : 0;
              const barWidth =
                reached > 0 ? Math.min(100, Math.max(overallPct, 4)) : 0;

              return (
                <Link
                  key={stage.id}
                  href={`/applications?stage=${stage.id}`}
                  className="block group space-y-1 rounded-lg p-1.5 -mx-1.5 hover:bg-accent/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${stage.dotColor}`}
                      />
                      <span className="font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                        {stage.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      {conversionRate !== null && (
                        <span className="text-xs text-muted-foreground rounded bg-muted/70 px-1.5 py-0.5">
                          {t("dashboard.funnelConversion", {
                            rate: conversionRate,
                          })}
                        </span>
                      )}
                      <span className="font-bold font-mono text-foreground min-w-[24px] text-right">
                        {reached}
                      </span>
                    </div>
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${stage.barColor}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="space-y-2 pt-1">
            {biggestDrop && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle
                  className="h-3.5 w-3.5 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span className="font-medium leading-snug">
                  {t("dashboard.funnelDropOffHighlight", {
                    from: biggestDrop.from,
                    to: biggestDrop.to,
                    rate: biggestDrop.dropRate,
                  })}
                </span>
              </div>
            )}

            {rejectedStage && (
              <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs">
                <Link
                  href="/applications?stage=REJECTED"
                  className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${rejectedStage.dotColor}`}
                  />
                  <span>{rejectedStage.label}</span>
                </Link>
                <span className="font-mono font-semibold text-muted-foreground tabular-nums">
                  {rejectedCount}
                </span>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              {t("dashboard.funnelCumulativeNote")}
            </p>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
