"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, Briefcase, Clock } from "lucide-react";
import {
  CountBadge,
  EmptySectionState,
  SectionCard,
  StatusBadge,
} from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { usePipelineStages } from "@/lib/stages";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { ApplicationStage, Job } from "@/types";
import type { ApplicationStats } from "@haihire/shared";

interface DashboardPipelineProps {
  pipelineJobs: Job[];
  totalActiveJobs?: number;
  statsByJob?: ApplicationStats["byJob"];
  canCreateJob?: boolean;
  isLoading?: boolean;
}

const MAX_VISIBLE_PIPELINE_JOBS = 6;

function getDeadlineBadgeInfo(
  applicationDeadline: string | null | undefined,
  t: (
    key:
      | "dashboard.deadlineExpired"
      | "dashboard.deadlineToday"
      | "dashboard.deadlineSoon",
    params?: Record<string, string | number>,
  ) => string,
): { label: string; className: string } | null {
  if (!applicationDeadline) return null;
  const parsed = new Date(applicationDeadline);
  if (Number.isNaN(parsed.getTime())) return null;

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const deadlineUtc = Date.UTC(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
  );
  const diffDays = Math.round((deadlineUtc - todayUtc) / 86_400_000);

  if (diffDays < 0) {
    return {
      label: t("dashboard.deadlineExpired"),
      className:
        "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900/60",
    };
  }
  if (diffDays === 0) {
    return {
      label: t("dashboard.deadlineToday"),
      className:
        "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/60",
    };
  }
  if (diffDays <= 7) {
    return {
      label: t("dashboard.deadlineSoon", { days: diffDays }),
      className:
        "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/60",
    };
  }
  return null;
}

export function DashboardPipeline({
  pipelineJobs,
  totalActiveJobs,
  statsByJob,
  canCreateJob = true,
  isLoading = false,
}: DashboardPipelineProps) {
  const router = useRouter();
  const { t } = useI18n();
  const pipelineStages = usePipelineStages();
  const headerCount = totalActiveJobs ?? pipelineJobs.length;
  const visibleJobs = pipelineJobs.slice(0, MAX_VISIBLE_PIPELINE_JOBS);
  const hasMoreJobs = headerCount > visibleJobs.length;

  return (
    <SectionCard
      padding="sm"
      className="h-full flex flex-col justify-between sm:p-5 space-y-3"
    >
      <div className="space-y-3 flex-1 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 shrink-0 pb-3 border-b border-border">
          <div className="flex items-center gap-2 min-w-0">
            <Activity
              className="h-4 w-4 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <h2 className="text-sm font-bold text-foreground truncate">
              {t("dashboard.hiringPipeline")}
            </h2>
            {!isLoading && (
              <CountBadge
                count={headerCount}
                size="sm"
                className="border border-border"
              />
            )}
          </div>
          <Link
            href="/jobs"
            title={t("dashboard.allJobs")}
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 transition-colors shrink-0 p-1 -mr-1 sm:p-0 sm:mr-0"
          >
            <span className="sr-only sm:not-sr-only">
              {t("dashboard.allJobs")}
            </span>
            <ArrowRight
              className="h-3.5 w-3.5 sm:h-3 sm:w-3"
              aria-hidden="true"
            />
          </Link>
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="flex-1 space-y-3">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="p-3 rounded-lg border border-border/80 bg-muted/20 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <Skeleton className="h-2 w-full rounded-full" />
                <div className="flex gap-2">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-16" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleJobs.length === 0 ? (
          <EmptySectionState
            icon={Briefcase}
            title={t("dashboard.noActiveJobs")}
            action={
              canCreateJob ? (
                <Link
                  href="/jobs/new"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  {t("jobs.createJob")}
                </Link>
              ) : undefined
            }
            className="flex-1"
          />
        ) : (
          <div className="divide-y divide-border/70">
            {visibleJobs.map((job) => {
              const jobStats = statsByJob?.[job.id];
              const stageCounts: Record<ApplicationStage, number> = {
                APPLIED: jobStats?.byStage.APPLIED ?? 0,
                SCREENING: jobStats?.byStage.SCREENING ?? 0,
                INTERVIEW: jobStats?.byStage.INTERVIEW ?? 0,
                OFFER: jobStats?.byStage.OFFER ?? 0,
                HIRED: jobStats?.byStage.HIRED ?? 0,
                REJECTED: jobStats?.byStage.REJECTED ?? 0,
              };
              const totalPipeline = jobStats?.total ?? 0;
              const deadlineBadge = getDeadlineBadgeInfo(
                job.applicationDeadline,
                t,
              );
              const hasOpeningsTarget =
                typeof job.openings === "number" && job.openings > 0;
              const activeStages =
                totalPipeline > 0
                  ? pipelineStages.filter((s) => (stageCounts[s.id] || 0) > 0)
                  : pipelineStages.filter((s) => s.id !== "REJECTED");

              return (
                <div
                  key={job.id}
                  className="py-3 first:pt-0.5 last:pb-0.5 space-y-2"
                >
                  {/* Row 1: Job Title + Compact Status Pills */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2">
                    <Link
                      href={`/jobs/${job.id}/pipeline`}
                      className="text-xs font-bold text-foreground hover:text-primary transition-colors truncate min-w-0 sm:flex-1"
                      title={job.title}
                    >
                      {job.title}
                    </Link>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {stageCounts.APPLIED > 0 && (
                        <StatusBadge tone="warning" className="tabular-nums">
                          {t("dashboard.pipelineNewCount", {
                            count: stageCounts.APPLIED,
                          })}
                        </StatusBadge>
                      )}
                      {hasOpeningsTarget && (
                        <StatusBadge
                          tone={
                            stageCounts.HIRED >= (job.openings ?? 0)
                              ? "success"
                              : "neutral"
                          }
                          className="tabular-nums"
                        >
                          {t("dashboard.hiredTarget", {
                            hired: stageCounts.HIRED,
                            openings: job.openings ?? 0,
                          })}
                        </StatusBadge>
                      )}
                      {deadlineBadge && (
                        <StatusBadge
                          className={cn("gap-1", deadlineBadge.className)}
                        >
                          <Clock
                            className="h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{deadlineBadge.label}</span>
                        </StatusBadge>
                      )}
                      <StatusBadge tone="neutral" className="tabular-nums">
                        {t("dashboard.pipelineApplicationsCount", {
                          count: totalPipeline,
                        })}
                      </StatusBadge>
                    </div>
                  </div>

                  {/* Row 2: Unified Stacked Bar + Non-Empty Stage Counts */}
                  <div className="h-2 w-full rounded-full bg-muted flex overflow-hidden">
                    {pipelineStages.map((stage) => {
                      const count = stageCounts[stage.id] || 0;
                      const pct =
                        totalPipeline > 0 ? (count / totalPipeline) * 100 : 0;
                      if (pct <= 0) return null;
                      return (
                        <div
                          key={stage.id}
                          style={{ width: `${pct}%` }}
                          className={`${stage.barColor} h-full transition-all`}
                          title={`${stage.label}: ${count}`}
                        />
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    {activeStages.map((stage) => {
                      const count = stageCounts[stage.id] || 0;
                      return (
                        <button
                          type="button"
                          key={stage.id}
                          onClick={() =>
                            router.push(
                              `/jobs/${job.id}/pipeline?stage=${stage.id}`,
                            )
                          }
                          className={cn(
                            "inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs transition-colors cursor-pointer hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            count === 0 && "opacity-60",
                          )}
                          title={`${stage.label}: ${count}`}
                          aria-label={`${stage.label}: ${count}`}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full shrink-0",
                              stage.dotColor,
                            )}
                            aria-hidden="true"
                          />
                          <span className="text-muted-foreground">
                            {stage.label}
                          </span>
                          <span className="font-mono font-semibold tabular-nums text-foreground">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {hasMoreJobs && (
        <div className="pt-2 border-t border-border flex justify-end">
          <Link
            href="/jobs"
            className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
          >
            <span>{t("dashboard.allJobs")}</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      )}
    </SectionCard>
  );
}
