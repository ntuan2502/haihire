"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, Briefcase, Clock } from "lucide-react";
import { StatusBadge } from "@/components/shared";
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

  return (
    <div className="flex flex-col h-auto max-h-[460px] lg:h-[600px] lg:max-h-none rounded-xl border border-border bg-card p-4 sm:p-5 text-card-foreground shadow-xs">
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
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-secondary text-secondary-foreground border border-border shrink-0">
              {headerCount}
            </span>
          )}
        </div>
        <Link
          href="/jobs"
          title={t("dashboard.allJobs")}
          className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 transition-colors shrink-0 p-1 -mr-1 sm:p-0 sm:mr-0"
        >
          <ArrowRight
            className="h-3.5 w-3.5 sm:h-3 sm:w-3"
            aria-hidden="true"
          />
          <span className="sr-only sm:not-sr-only">
            {t("dashboard.allJobs")}
          </span>
        </Link>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex-1 pt-3 space-y-3 overflow-hidden">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="p-3.5 rounded-lg border border-border/80 bg-muted/20 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
              <div className="grid grid-cols-3 gap-1.5">
                <Skeleton className="h-7 rounded-md" />
                <Skeleton className="h-7 rounded-md" />
                <Skeleton className="h-7 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      ) : pipelineJobs.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center space-y-2">
          <Briefcase
            className="h-8 w-8 text-muted-foreground/50"
            aria-hidden="true"
          />
          <p className="text-xs text-muted-foreground font-medium">
            {t("dashboard.noActiveJobs")}
          </p>
          {canCreateJob && (
            <Link
              href="/jobs/new"
              className="text-xs font-semibold text-primary hover:underline"
            >
              {t("jobs.createJob")}
            </Link>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto pt-3 pr-1.5 -mr-1.5 space-y-3">
          {pipelineJobs.map((job) => {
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

            return (
              <div
                key={job.id}
                className="@container p-3.5 rounded-lg border border-border/80 bg-muted/30 space-y-2.5 transition-colors hover:border-border"
              >
                {/* Job Title & Total Applications */}
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/jobs/${job.id}/pipeline`}
                    className="text-xs font-bold text-foreground hover:text-primary transition-colors truncate min-w-0"
                    title={job.title}
                  >
                    {job.title}
                  </Link>
                  <StatusBadge tone="neutral" className="tabular-nums">
                    {t("dashboard.pipelineApplicationsCount", {
                      count: totalPipeline,
                    })}
                  </StatusBadge>
                </div>

                {/* Hiring Target & Deadline Meta */}
                {(hasOpeningsTarget || deadlineBadge) && (
                  <div className="flex flex-wrap items-center gap-1.5">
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
                  </div>
                )}

                {/* Multi-segment Progress Bar */}
                <div className="h-1.5 w-full rounded-full bg-muted flex overflow-hidden">
                  {pipelineStages.map((stage) => {
                    const count = stageCounts[stage.id] || 0;
                    const pct =
                      totalPipeline > 0 ? (count / totalPipeline) * 100 : 0;
                    if (pct <= 0) return null;
                    return (
                      <div
                        key={stage.id}
                        style={{ width: `${pct}%` }}
                        className={`${stage.barColor} h-full`}
                        title={`${stage.label}: ${count}`}
                      />
                    );
                  })}
                </div>

                {/* Stage Metric Pills */}
                <div className="grid grid-cols-2 @xs:grid-cols-3 gap-1.5 pt-0.5">
                  {pipelineStages.map((stage) => {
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
                        className={`flex items-center justify-between px-2 py-1 rounded-md ${stage.cardBg} border ${stage.cardBorder} cursor-pointer ${stage.cardHover} transition-colors text-left`}
                        title={`${stage.label}: ${count}`}
                        aria-label={`${stage.label}: ${count}`}
                      >
                        <span
                          className={`text-xs font-semibold ${stage.textColor} opacity-85 truncate mr-1`}
                        >
                          {stage.label}
                        </span>
                        <span
                          className={`text-xs font-semibold font-mono tabular-nums ${stage.textColor} shrink-0`}
                        >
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
  );
}
