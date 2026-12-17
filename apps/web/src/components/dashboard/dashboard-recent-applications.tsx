"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Clock, FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocalization } from "@/components/providers";
import {
  CountBadge,
  EmptySectionState,
  SectionCard,
  StageBadge,
} from "@/components/shared";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  cn,
  formatRelativeTime,
  getCandidateDisplayName,
  getInitials,
} from "@/lib/utils";
import { useI18n } from "@/i18n";
import type { Application, Job } from "@/types";

interface DashboardRecentApplicationsProps {
  applications: Application[];
  jobs?: Job[];
  totalCount?: number;
  isLoading?: boolean;
}

function getScoreBadgeClasses(score: number): string {
  if (score >= 80) {
    return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20";
  }
  if (score >= 60) {
    return "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20";
  }
  return "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20";
}

export function DashboardRecentApplications({
  applications,
  jobs = [],
  totalCount,
  isLoading = false,
}: DashboardRecentApplicationsProps) {
  const { t, locale } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const badgeCount = totalCount ?? applications.length;
  const visibleApps = useMemo(() => applications.slice(0, 8), [applications]);
  const hasAnyMatchScore = useMemo(
    () => visibleApps.some((app) => typeof app.matchScore === "number"),
    [visibleApps],
  );

  const jobsById = useMemo(() => {
    const map = new Map<string, Job>();
    for (const job of jobs) {
      map.set(job.id, job);
    }
    return map;
  }, [jobs]);

  return (
    <SectionCard padding="sm" className="flex flex-col sm:p-5 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0 pb-3 border-b border-border">
        <div className="flex items-center gap-2 min-w-0">
          <Clock
            className="h-4 w-4 text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <h2 className="text-sm font-bold text-foreground truncate">
            {t("dashboard.recentApplications")}
          </h2>
          {!isLoading && badgeCount > 0 && (
            <CountBadge
              count={badgeCount}
              size="sm"
              className="border border-border"
            />
          )}
        </div>
        <Link
          href="/applications"
          title={t("common.viewAll")}
          className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 transition-colors shrink-0 p-1 -mr-1 sm:p-0 sm:mr-0"
        >
          <span className="sr-only sm:not-sr-only">{t("common.viewAll")}</span>
          <ArrowRight
            className="h-3.5 w-3.5 sm:h-3 sm:w-3"
            aria-hidden="true"
          />
        </Link>
      </div>

      {/* Applications Content */}
      {isLoading ? (
        <div className="space-y-3 py-1">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="flex items-center justify-between gap-3 py-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-36" />
                  <Skeleton className="h-3 w-28" />
                </div>
              </div>
              <Skeleton className="h-5 w-16 rounded-md shrink-0" />
            </div>
          ))}
        </div>
      ) : visibleApps.length === 0 ? (
        <EmptySectionState
          icon={FileText}
          title={t("dashboard.noApplicationsYet")}
          className="flex-1 mt-1"
        />
      ) : (
        <>
          {/* Mobile 2-Row Feed (preserves full candidate name & stage) */}
          <div className="divide-y divide-border/60 md:hidden">
            {visibleApps.map((app) => {
              const jobTitle =
                app.job?.title ||
                jobsById.get(app.jobId)?.title ||
                t("common.openRoleFallback");
              const candidateDisplay = getCandidateDisplayName(
                app,
                locOverrides,
              );

              return (
                <Link
                  key={app.id}
                  href={`/applications/${app.id}`}
                  className="block py-3 px-1.5 rounded-xl hover:bg-accent/50 transition-colors cursor-pointer group space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-xs">
                        {getInitials(candidateDisplay)}
                      </div>
                      <span className="text-xs font-bold text-foreground group-hover:text-primary transition-colors truncate min-w-0">
                        {candidateDisplay}
                      </span>
                    </div>
                    <StageBadge stage={app.stage} className="shrink-0" />
                  </div>
                  <div className="flex items-center justify-between gap-2 pl-9 text-xs text-muted-foreground">
                    <span className="truncate min-w-0 flex-1">{jobTitle}</span>
                    <span className="shrink-0 tabular-nums whitespace-nowrap">
                      {formatRelativeTime(app.createdAt, {
                        defaultLanguage: locale,
                      })}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Desktop Scannable Activity Table */}
          <div className="hidden md:block overflow-x-auto">
            <Table className="table-fixed w-full">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead
                    className={cn(
                      "text-xs",
                      hasAnyMatchScore ? "w-[28%]" : "w-[32%]",
                    )}
                  >
                    {t("dashboard.recentColCandidate")}
                  </TableHead>
                  <TableHead
                    className={cn(
                      "text-xs",
                      hasAnyMatchScore ? "w-[34%]" : "w-[38%]",
                    )}
                  >
                    {t("dashboard.recentColRole")}
                  </TableHead>
                  <TableHead
                    className={cn(
                      "text-xs",
                      hasAnyMatchScore ? "w-[14%]" : "w-[15%]",
                    )}
                  >
                    {t("dashboard.recentColStage")}
                  </TableHead>
                  {hasAnyMatchScore && (
                    <TableHead className="text-xs text-right w-[10%]">
                      {t("dashboard.recentColMatch")}
                    </TableHead>
                  )}
                  <TableHead
                    className={cn(
                      "text-xs text-right",
                      hasAnyMatchScore ? "w-[14%]" : "w-[15%]",
                    )}
                  >
                    {t("dashboard.recentColApplied")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleApps.map((app) => {
                  const jobTitle =
                    app.job?.title ||
                    jobsById.get(app.jobId)?.title ||
                    t("common.openRoleFallback");
                  const candidateDisplay = getCandidateDisplayName(
                    app,
                    locOverrides,
                  );

                  return (
                    <TableRow key={app.id} className="group">
                      <TableCell className="py-2.5">
                        <Link
                          href={`/applications/${app.id}`}
                          className="flex items-center gap-2.5 min-w-0 group-hover:text-primary transition-colors"
                        >
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-xs">
                            {getInitials(candidateDisplay)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <span className="text-xs font-semibold text-foreground group-hover:text-primary truncate block">
                              {candidateDisplay}
                            </span>
                            {app.candidateEmail && (
                              <span className="text-xs text-muted-foreground truncate block">
                                {app.candidateEmail}
                              </span>
                            )}
                          </div>
                        </Link>
                      </TableCell>
                      <TableCell className="py-2.5 text-xs text-muted-foreground truncate">
                        {jobTitle}
                      </TableCell>
                      <TableCell className="py-2.5">
                        <StageBadge stage={app.stage} />
                      </TableCell>
                      {hasAnyMatchScore && (
                        <TableCell className="py-2.5 text-right tabular-nums">
                          {typeof app.matchScore === "number" ? (
                            <span
                              className={cn(
                                "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-mono font-semibold",
                                getScoreBadgeClasses(app.matchScore),
                              )}
                            >
                              {app.matchScore}%
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                      )}
                      <TableCell className="py-2.5 text-right text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                        {formatRelativeTime(app.createdAt, {
                          defaultLanguage: locale,
                        })}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </SectionCard>
  );
}
