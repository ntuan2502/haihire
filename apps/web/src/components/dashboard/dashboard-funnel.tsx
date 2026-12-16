"use client";

import Link from "next/link";
import { ArrowRight, Filter } from "lucide-react";
import { StatusBadge } from "@/components/shared";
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

  return (
    <div className="flex flex-col rounded-xl border border-border bg-card p-4 sm:p-5 text-card-foreground shadow-xs space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pb-3 border-b border-border">
        <div className="order-1 flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
          <Filter
            className="h-4 w-4 text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <h2 className="text-sm font-bold text-foreground truncate">
            {t("dashboard.funnelTitle")}
          </h2>
        </div>
        {!isLoading && totalApplications > 0 && (
          <div className="order-3 basis-full sm:order-2 sm:basis-auto">
            <StatusBadge tone="success" className="tabular-nums">
              {t("dashboard.funnelHireRate", { rate: hireRate })}
            </StatusBadge>
          </div>
        )}
        <Link
          href="/applications"
          title={t("common.viewAll")}
          className="order-2 ml-auto sm:order-3 text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 transition-colors shrink-0 p-1 -mr-1 sm:p-0 sm:mr-0"
        >
          <ArrowRight
            className="h-3.5 w-3.5 sm:h-3 sm:w-3"
            aria-hidden="true"
          />
          <span className="sr-only sm:not-sr-only">{t("common.viewAll")}</span>
        </Link>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3 py-1">
          {[1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-16" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
            </div>
          ))}
        </div>
      ) : totalApplications === 0 ? (
        <div className="flex flex-1 items-center justify-center py-8 text-xs text-muted-foreground">
          {t("dashboard.funnelEmpty")}
        </div>
      ) : (
        <div className="space-y-3">
          {progressiveStages.map((stage, index) => {
            const reached = reachedCounts[index] ?? 0;
            const prevReached = index > 0 ? (reachedCounts[index - 1] ?? 0) : 0;
            const conversionRate =
              index > 0 && prevReached > 0
                ? Math.round((reached / prevReached) * 100)
                : null;
            const barWidth =
              reached > 0
                ? Math.min(
                    100,
                    Math.max(Math.round((reached / maxReached) * 100), 3),
                  )
                : 0;

            return (
              <Link
                key={stage.id}
                href={`/applications?stage=${stage.id}`}
                className="block group space-y-1.5 rounded-lg p-1 -mx-1 hover:bg-accent/40 transition-colors"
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

                  <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                    {conversionRate !== null && (
                      <span className="text-xs text-muted-foreground">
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

                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${stage.barColor}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </Link>
            );
          })}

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

          <p className="text-xs text-muted-foreground pt-1">
            {t("dashboard.funnelCumulativeNote")}
          </p>
        </div>
      )}
    </div>
  );
}
