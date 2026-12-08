"use client";

import Link from "next/link";
import { Calendar, CalendarPlus, ArrowRight, User } from "lucide-react";
import { getCandidateDisplayName } from "@/lib/utils";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import {
  InterviewDateTime,
  InterviewFormatBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";
import type { Job, Application } from "@/types";

export interface DashboardInterviewItem {
  application: Application;
  interview: ScheduledInterviewInfo;
  job?: Job;
}

interface DashboardUpcomingInterviewsProps {
  upcomingInterviews: DashboardInterviewItem[];
  totalCount?: number;
}

export function DashboardUpcomingInterviews({
  upcomingInterviews,
  totalCount,
}: DashboardUpcomingInterviewsProps) {
  const { t } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const badgeCount = totalCount ?? upcomingInterviews.length;

  return (
    <div className="flex flex-col h-auto max-h-[460px] lg:h-[600px] lg:max-h-none rounded-xl border border-border bg-card p-4 sm:p-5 text-card-foreground shadow-xs">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0 pb-3 border-b border-border">
        <div className="flex items-center gap-2 min-w-0">
          <Calendar
            className="h-4 w-4 text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <h2 className="text-sm font-bold text-foreground truncate">
            {t("dashboard.upcomingInterviews")}
          </h2>
          {badgeCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20 shrink-0">
              {badgeCount}
            </span>
          )}
        </div>
        <Link
          href="/interviews"
          className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 transition-colors shrink-0"
        >
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
          <span>{t("common.viewAll")}</span>
        </Link>
      </div>

      {/* Scrollable Interviews Content */}
      {upcomingInterviews.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center space-y-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-1">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-xs font-bold text-foreground">
            {t("dashboard.noUpcomingInterviews")}
          </h3>
          <p className="text-[11px] text-muted-foreground">
            {t("dashboard.next7Days")}
          </p>
          <Link
            href="/interviews"
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline cursor-pointer"
          >
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("dashboard.scheduleNew")}</span>
          </Link>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto pt-1 pr-1.5 -mr-1.5 divide-y divide-border/60">
          {upcomingInterviews.map((item, idx) => {
            const { application: app, interview: intv, job } = item;
            const candidateDisplay = getCandidateDisplayName(app, locOverrides);

            return (
              <div
                key={intv.id || `${app.id}-${intv.scheduledAt}-${idx}`}
                className="py-3 px-1.5 space-y-2 group hover:bg-accent/50 rounded-xl transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <Link
                      href="/interviews"
                      className="text-xs font-bold text-foreground group-hover:text-primary transition-colors truncate block"
                    >
                      {candidateDisplay}
                    </Link>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {job?.title || t("jobs.title")}
                    </p>
                  </div>

                  <InterviewRoundBadge interview={intv} className="shrink-0" />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <InterviewDateTime
                    scheduledAt={intv.scheduledAt}
                    showRelativeBadge
                  />
                  <InterviewFormatBadge interview={intv} />
                </div>

                {intv.interviewer && (
                  <div className="flex items-center gap-1 text-[11px] text-muted-foreground min-w-0">
                    <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{intv.interviewer}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
