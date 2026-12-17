"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, CalendarPlus, User } from "lucide-react";
import { extractDateTimeInTimezone } from "@haihire/shared";
import {
  EmptySectionState,
  SectionCard,
  SegmentedTabs,
  ToggleSwitch,
} from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import {
  cn,
  getCandidateDisplayName,
  resolveEffectiveTimezone,
} from "@/lib/utils";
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

const MAX_VISIBLE_INTERVIEWS = 4;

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

function shiftYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = String(dt.getUTCFullYear()).padStart(4, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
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
  const effectiveTimezone = resolveEffectiveTimezone(
    localization.timezone,
    isConfigured,
  );
  const [activeTab, setActiveTab] = useState<InterviewWidgetTab>("UPCOMING");
  const mineToggleId = useId();

  const upcomingBadgeCount = totalCount ?? upcomingInterviews.length;
  const awaitingBadgeCount = awaitingTotalCount ?? awaitingInterviews.length;

  const isUpcoming = activeTab === "UPCOMING";
  const allActiveItems = isUpcoming ? upcomingInterviews : awaitingInterviews;
  const visibleItems = allActiveItems.slice(0, MAX_VISIBLE_INTERVIEWS);
  const activeTotalCount = isUpcoming ? upcomingBadgeCount : awaitingBadgeCount;
  const hasMoreItems = activeTotalCount > visibleItems.length;
  const activeLoading = isUpcoming ? upcomingLoading : awaitingLoading;

  const viewAllParams = new URLSearchParams();
  if (!isUpcoming) viewAllParams.set("tab", "AWAITING");
  if (showMineToggle && onlyMine) viewAllParams.set("mine", "true");
  const viewAllQuery = viewAllParams.toString();
  const viewAllHref = viewAllQuery
    ? `/interviews?${viewAllQuery}`
    : "/interviews";

  const groupedUpcoming = useMemo(() => {
    const todayYmd = extractDateTimeInTimezone(
      new Date().toISOString(),
      effectiveTimezone,
    ).date;
    const tomorrowYmd = shiftYmd(todayYmd, 1);

    const todayItems: DashboardInterviewItem[] = [];
    const tomorrowItems: DashboardInterviewItem[] = [];
    const laterItems: DashboardInterviewItem[] = [];

    for (const item of visibleItems) {
      const itemYmd = item.interview.scheduledAt
        ? extractDateTimeInTimezone(
            item.interview.scheduledAt,
            effectiveTimezone,
          ).date
        : "";
      if (itemYmd === todayYmd) {
        todayItems.push(item);
      } else if (itemYmd === tomorrowYmd) {
        tomorrowItems.push(item);
      } else {
        laterItems.push(item);
      }
    }

    const groups: Array<{
      id: string;
      label: string;
      items: DashboardInterviewItem[];
    }> = [];
    if (todayItems.length > 0) {
      groups.push({
        id: "today",
        label: t("dashboard.interviewsGroupToday", {
          count: todayItems.length,
        }),
        items: todayItems,
      });
    }
    if (tomorrowItems.length > 0) {
      groups.push({
        id: "tomorrow",
        label: t("dashboard.interviewsGroupTomorrow", {
          count: tomorrowItems.length,
        }),
        items: tomorrowItems,
      });
    }
    if (laterItems.length > 0) {
      groups.push({
        id: "upcoming",
        label: t("dashboard.interviewsGroupUpcoming", {
          count: laterItems.length,
        }),
        items: laterItems,
      });
    }
    return groups;
  }, [visibleItems, effectiveTimezone, t]);

  const renderInterviewRow = (item: DashboardInterviewItem, idx: number) => {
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
        className="py-2.5 px-2 space-y-1.5 group hover:bg-accent/50 rounded-xl transition-colors"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1 sm:gap-2">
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

          <InterviewRoundBadge
            interview={intv}
            className="self-start shrink-0 max-w-full"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <InterviewDateTime scheduledAt={intv.scheduledAt} showRelativeBadge />
          <InterviewFormatBadge interview={intv} />
        </div>

        {(intv.interviewer || showSelfSuffix || hasScorecard || canRate) && (
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
              {intv.interviewer && (
                <>
                  <User className="h-3 w-3 shrink-0" aria-hidden="true" />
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
  };

  return (
    <SectionCard
      padding="sm"
      className="h-full flex flex-col justify-between sm:p-5 space-y-3"
    >
      <div className="space-y-3 flex-1 flex flex-col">
        {/* Header with Only Mine toggle so tabs stay clean on 1 line */}
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 pb-3 border-b border-border">
          <div className="flex items-center gap-2 min-w-0">
            <Calendar
              className="h-4 w-4 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <h2 className="text-sm font-bold text-foreground truncate">
              {t("dashboard.interviewsTitle")}
            </h2>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {showMineToggle && onToggleOnlyMine && (
              <div className="flex items-center gap-1.5">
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

            <Link
              href={viewAllHref}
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
        </div>

        {/* Dedicated Segmented Switcher hugging its tabs on desktop */}
        <div className="w-full sm:w-fit">
          <SegmentedTabs
            size="sm"
            fullWidthOnMobile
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
        </div>

        {/* Content */}
        {activeLoading ? (
          <div className="flex-1 space-y-3">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="py-2 px-1.5 space-y-2">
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
        ) : visibleItems.length === 0 ? (
          <EmptySectionState
            icon={Calendar}
            title={
              isUpcoming
                ? t("dashboard.noUpcomingInterviews")
                : t("dashboard.noAwaitingInterviews")
            }
            action={
              isUpcoming && canCreateInterview ? (
                <Link
                  href="/interviews"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t("dashboard.scheduleNew")}</span>
                </Link>
              ) : undefined
            }
            className="flex-1"
          />
        ) : isUpcoming ? (
          <div className="space-y-3">
            {groupedUpcoming.map((group) => (
              <div key={group.id} className="space-y-1">
                <div className="px-2 py-1 text-xs font-semibold text-muted-foreground bg-muted/40 rounded-md">
                  {group.label}
                </div>
                <div className="divide-y divide-border/60">
                  {group.items.map((item, idx) =>
                    renderInterviewRow(item, idx),
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {visibleItems.map((item, idx) => renderInterviewRow(item, idx))}
          </div>
        )}
      </div>

      {hasMoreItems && (
        <div className="pt-2 border-t border-border flex justify-end">
          <Link
            href={viewAllHref}
            className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
          >
            <span>{t("common.viewAll")}</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      )}
    </SectionCard>
  );
}
