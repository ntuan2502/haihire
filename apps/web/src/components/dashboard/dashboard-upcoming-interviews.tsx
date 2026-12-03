"use client";

import Link from "next/link";
import {
  Calendar,
  CalendarPlus,
  ArrowRight,
  Video,
  MapPin,
  User,
} from "lucide-react";
import { extractDateTimeInTimezone } from "@haihire/shared";
import {
  addDaysToYmd,
  formatDate,
  formatTime,
  getCandidateDisplayName,
  getInitials,
  resolveEffectiveTimezone,
} from "@/lib/utils";
import {
  getInterviewTypeLabel,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import { useLocalization } from "@/components/providers/localization-provider";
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
  const effectiveTimezone = resolveEffectiveTimezone(
    localization.timezone,
    isConfigured,
  );
  const badgeCount = totalCount ?? upcomingInterviews.length;
  const todayYmd = extractDateTimeInTimezone(
    new Date(),
    effectiveTimezone,
  ).date;
  const tomorrowYmd = addDaysToYmd(todayYmd, 1);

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
          <ArrowRight className="h-3 w-3" />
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
            const dateYmd = extractDateTimeInTimezone(
              intv.scheduledAt,
              effectiveTimezone,
            ).date;
            const formattedTime = formatTime(intv.scheduledAt);
            const isToday = Boolean(dateYmd && dateYmd === todayYmd);
            const isTomorrow = Boolean(dateYmd && dateYmd === tomorrowYmd);
            const isOnline = intv.format !== "OFFICE";
            const candidateDisplay = getCandidateDisplayName(app);
            const dateBadgeText = isToday
              ? `${t("dashboard.today")} ${formattedTime}`
              : isTomorrow
                ? `${t("dashboard.tomorrow")} ${formattedTime}`
                : `${formatDate(intv.scheduledAt)} ${formattedTime}`;

            return (
              <div
                key={intv.id || `${app.id}-${intv.scheduledAt}-${idx}`}
                className="py-3 px-1 space-y-2 group hover:bg-accent/50 rounded-xl transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="h-8 w-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                      {getInitials(candidateDisplay)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Link
                          href="/interviews"
                          className="text-xs font-bold text-foreground group-hover:text-primary transition-colors truncate max-w-[130px]"
                        >
                          {candidateDisplay}
                        </Link>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          •
                        </span>
                        <span className="text-[10px] font-medium text-muted-foreground truncate">
                          {getInterviewTypeLabel(intv.type, t)}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {job?.title || t("jobs.title")}
                      </p>
                    </div>
                  </div>

                  {/* Date pill */}
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                      isToday
                        ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60"
                        : isTomorrow
                          ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60"
                          : "bg-muted text-muted-foreground border border-border"
                    }`}
                  >
                    {dateBadgeText}
                  </span>
                </div>

                {/* Bottom details row */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground pl-0 sm:pl-10.5">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="flex items-center gap-1 truncate max-w-[110px]">
                      <User className="h-3 w-3 text-muted-foreground shrink-0" />
                      <span className="truncate">{intv.interviewer}</span>
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      {isOnline ? (
                        <>
                          <Video className="h-3 w-3 text-emerald-500 shrink-0" />
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium text-[10px]">
                            {intv.format}
                          </span>
                        </>
                      ) : (
                        <>
                          <MapPin className="h-3 w-3 text-rose-500 shrink-0" />
                          <span className="text-rose-600 dark:text-rose-400 font-medium text-[10px]">
                            {t("dashboard.officeMeeting")}
                          </span>
                        </>
                      )}
                    </span>
                  </div>

                  {intv.linkOrLocation?.startsWith("http") && (
                    <a
                      href={intv.linkOrLocation}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary/10 text-primary text-[11px] font-bold hover:bg-primary/20 transition-colors shrink-0"
                    >
                      <Video className="h-2.5 w-2.5" />
                      <span>{t("dashboard.joinMeeting")}</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
