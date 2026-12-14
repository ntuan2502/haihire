"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Clock, FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocalization } from "@/components/providers";
import { StageBadge } from "@/components/shared";
import {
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

  const jobsById = useMemo(() => {
    const map = new Map<string, Job>();
    for (const job of jobs) {
      map.set(job.id, job);
    }
    return map;
  }, [jobs]);

  return (
    <div className="flex flex-col h-auto max-h-[460px] lg:h-[600px] lg:max-h-none rounded-xl border border-border bg-card p-4 sm:p-5 text-card-foreground shadow-xs">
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
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-secondary text-secondary-foreground border border-border shrink-0">
              {badgeCount}
            </span>
          )}
        </div>
        <Link
          href="/applications"
          title={t("common.viewAll")}
          className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 transition-colors shrink-0 p-1 -mr-1 sm:p-0 sm:mr-0"
        >
          <ArrowRight
            className="h-3.5 w-3.5 sm:h-3 sm:w-3"
            aria-hidden="true"
          />
          <span className="sr-only sm:not-sr-only">{t("common.viewAll")}</span>
        </Link>
      </div>

      {/* Applications List */}
      {isLoading ? (
        <div className="flex-1 pt-2 space-y-3 overflow-hidden">
          {[1, 2, 3, 4, 5].map((item) => (
            <div
              key={item}
              className="flex items-center justify-between gap-3 py-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
              <Skeleton className="h-3 w-12 shrink-0" />
            </div>
          ))}
        </div>
      ) : applications.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center space-y-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-1">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-xs font-semibold text-foreground">
            {t("dashboard.noApplicationsYet")}
          </h3>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto pt-1 pr-1.5 -mr-1.5 divide-y divide-border/60">
          {applications.map((app) => {
            const jobTitle =
              app.job?.title ||
              jobsById.get(app.jobId)?.title ||
              t("common.openRoleFallback");
            const candidateDisplay = getCandidateDisplayName(app, locOverrides);

            return (
              <Link
                key={app.id}
                href={`/applications/${app.id}`}
                className="flex items-center justify-between py-3 px-2 rounded-xl hover:bg-accent/50 transition-colors cursor-pointer group gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Avatar with Initials */}
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-xs">
                    {getInitials(candidateDisplay)}
                  </div>

                  {/* Name + Status + Role */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-foreground group-hover:text-primary transition-colors truncate max-w-[140px]">
                        {candidateDisplay}
                      </span>
                      <StageBadge stage={app.stage} />
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {jobTitle}
                    </p>
                  </div>
                </div>

                {/* Timestamp */}
                <span className="text-xs text-muted-foreground shrink-0">
                  {formatRelativeTime(app.createdAt, {
                    defaultLanguage: locale,
                  })}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
