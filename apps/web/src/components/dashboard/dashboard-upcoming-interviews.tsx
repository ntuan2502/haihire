"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, CalendarPlus, User } from "lucide-react";
import { SegmentedTabs, ToggleSwitch } from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, getCandidateDisplayName } from "@/lib/utils";
import {
  canEditInterviewScorecard,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import {
  InterviewDateTime,
  InterviewFormatBadge,
  InterviewRateButton,
  InterviewRatingBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";
import type { Application, Job } from "@/types";

export interface DashboardInterviewItem {
  application: Application;
  interview: ScheduledInterviewInfo;
  job?: Job;
  jobTitle?: string;
}

type InterviewWidgetTab = "UPCOMING" | "AWAITING";

interface DashboardUpcomingInterviewsProps {
  upcomingInterviews: DashboardInterviewItem[];
  totalCount?: number;
  upcomingLoading?: boolean;
  awaitingInterviews?: DashboardInterviewItem[];
  awaitingTotalCount?: number;
  awaitingLoading?: boolean;
  currentUserId?: string | null;
  canCreateInterview?: boolean;
  canViewApplications?: boolean;
  canSubmitScorecard?: boolean;
  onOpenScorecard?: (
    app: Application,
    interview: ScheduledInterviewInfo,
  ) => void;
  showMineToggle?: boolean;
  onlyMine?: boolean;
  onToggleOnlyMine?: (checked: boolean) => void;
}

export function DashboardUpcomingInterviews({
  upcomingInterviews,
  totalCount,
  upcomingLoading = false,
  awaitingInterviews = [],
  awaitingTotalCount,
  awaitingLoading = false,
  currentUserId,
  canCreateInterview = true,
  canViewApplications = true,
  canSubmitScorecard = false,
  onOpenScorecard,
  showMineToggle = false,
  onlyMine = false,
  onToggleOnlyMine,
}: DashboardUpcomingInterviewsProps) {
  const { t } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const [activeTab, setActiveTab] = useState<InterviewWidgetTab>("UPCOMING");
  const mineToggleId = useId();

  const upcomingBadgeCount = totalCount ?? upcomingInterviews.length;
  const awaitingBadgeCount = awaitingTotalCount ?? awaitingInterviews.length;

  const isUpcoming = activeTab === "UPCOMING";
  const activeItems = isUpcoming ? upcomingInterviews : awaitingInterviews;
  const activeLoading = isUpcoming ? upcomingLoading : awaitingLoading;
  const viewAllParams = new URLSearchParams();
  if (!isUpcoming) viewAllParams.set("tab", "AWAITING");
  if (showMineToggle && onlyMine) viewAllParams.set("mine", "true");
  const viewAllQuery = viewAllParams.toString();
  const viewAllHref = viewAllQuery
    ? `/interviews?${viewAllQuery}`
    : "/interviews";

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
            {t("dashboard.interviewsTitle")}
          </h2>
        </div>
        <Link
          href={viewAllHref}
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

      {/* Upcoming / Awaiting Feedback Switcher + Only Mine Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 pb-2 shrink-0">
        <SegmentedTabs
          size="sm"
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              id: "UPCOMING",
              label: t("dashboard.tabUpcoming"),
              count: upcomingLoading ? undefined : upcomingBadgeCount,
            },
            {
              id: "AWAITING",
              label: t("dashboard.tabAwaiting"),
              count: awaitingLoading ? undefined : awaitingBadgeCount,
            },
          ]}
        />

        {showMineToggle && onToggleOnlyMine && (
          <div className="flex items-center gap-1.5 shrink-0">
            <ToggleSwitch
              id={mineToggleId}
              size="sm"
              checked={onlyMine}
              onCheckedChange={onToggleOnlyMine}
              ariaLabel={t("interviews.myInterviewsOnly")}
            />
            <label
              htmlFor={mineToggleId}
              className="text-xs font-medium text-muted-foreground cursor-pointer select-none whitespace-nowrap"
            >
              {t("interviews.myInterviewsOnly")}
            </label>
          </div>
        )}
      </div>

      {/* Content */}
      {activeLoading ? (
        <div className="flex-1 pt-2 space-y-3 overflow-hidden">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="py-2.5 px-1.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-5 w-20 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      ) : activeItems.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center space-y-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-1">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-xs font-bold text-foreground">
            {isUpcoming
              ? t("dashboard.noUpcomingInterviews")
              : t("dashboard.noAwaitingInterviews")}
          </h3>
          {isUpcoming && canCreateInterview && (
            <Link
              href="/interviews"
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline cursor-pointer"
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("dashboard.scheduleNew")}</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto pt-1 pr-1.5 -mr-1.5 divide-y divide-border/60">
          {activeItems.map((item, idx) => {
            const { application: app, interview: intv, job, jobTitle } = item;
            const candidateDisplay = getCandidateDisplayName(app, locOverrides);
            const resolvedJobTitle =
              job?.title || jobTitle || app.job?.title || t("jobs.title");
            const detailHref =
              canViewApplications && app.id
                ? `/applications/${app.id}?tab=interviews`
                : "/interviews";
            const isMine = Boolean(
              currentUserId &&
              intv.interviewerId &&
              intv.interviewerId === currentUserId,
            );
            const hasScorecard = Boolean(intv.scorecard && onOpenScorecard);
            const canRate =
              !intv.scorecard &&
              Boolean(onOpenScorecard) &&
              canEditInterviewScorecard({
                userId: currentUserId,
                interviewerId: intv.interviewerId,
                hasSubmitPermission: canSubmitScorecard,
                applicationStage: app.stage,
              });
            const showSelfSuffix = isMine && !onlyMine;

            return (
              <div
                key={intv.id || `${app.id}-${intv.scheduledAt}-${idx}`}
                className="py-3 px-2 space-y-2 group hover:bg-accent/50 rounded-xl transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <Link
                      href={detailHref}
                      className="text-xs font-bold text-foreground group-hover:text-primary hover:underline transition-colors truncate block"
                    >
                      {candidateDisplay}
                    </Link>
                    <p className="text-xs text-muted-foreground truncate">
                      {resolvedJobTitle}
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

                {(intv.interviewer ||
                  showSelfSuffix ||
                  hasScorecard ||
                  canRate) && (
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
                      {intv.interviewer && (
                        <>
                          <User
                            className="h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span
                            className={cn(
                              "truncate",
                              isMine && "font-medium text-foreground",
                            )}
                          >
                            {intv.interviewer}
                          </span>
                        </>
                      )}
                      {showSelfSuffix && (
                        <span className="text-muted-foreground font-normal shrink-0">
                          {t("dashboard.assignedToYou")}
                        </span>
                      )}
                    </div>
                    {hasScorecard && intv.scorecard ? (
                      <InterviewRatingBadge
                        rating={intv.scorecard.overallRating}
                        onClick={() => onOpenScorecard?.(app, intv)}
                        title={t("interviews.scorecardTooltip")}
                        ariaLabel={`${t("interviews.scorecardTooltip")} - ${candidateDisplay}`}
                      />
                    ) : canRate ? (
                      <InterviewRateButton
                        onClick={() => onOpenScorecard?.(app, intv)}
                        ariaLabel={`${t("interviews.rateNow")} - ${candidateDisplay}`}
                      />
                    ) : null}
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
