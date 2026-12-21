"use client";

import { useEffect, useState, useMemo } from "react";
import {
  FileText,
  Mail,
  Calendar,
  ArrowRightCircle,
  Star,
  Clock,
  User,
  UserPlus,
  Pencil,
  Upload,
  Trash2,
  RotateCcw,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import { type ActivityEvent } from "@/lib/email-templates";
import { getStageInfo } from "@/lib/stages";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers";
import {
  AppButton,
  CountBadge,
  EmptySectionState,
  LoadingSpinner,
  StatusBadge,
} from "@/components/shared";
import { ApplicationSectionCard } from "@/components/applications/detail/application-section-card";
import {
  useApplicationActivities,
  useCandidateActivities,
} from "@/hooks/use-queries";
import {
  TIMELINE_PAGE_SIZE,
  TIMELINE_SERVER_LIMIT,
  buildLocalizedTimelineEvent,
  formatTimelineTimestamp,
  getEventActionKey,
  getImportSourceLabel,
  getStageChangedTarget,
  getTimelineFilterChipClass,
  isFailedEmailEvent,
  isVisibleTimelineEvent,
  matchesTimelineFilter,
  mergeTimelinePages,
  resolveTimelineEventActor,
  upsertTimelinePage,
  type TimelineFilter,
} from "./timeline-helpers";

interface CandidateTimelineProps {
  candidateId?: string;
  applicationId?: string;
  candidateName?: string;
  candidateEmail?: string;
  initialEvents?: ActivityEvent[];
  collapsible?: boolean;
  className?: string;
}

export function CandidateTimeline({
  candidateId,
  applicationId,
  candidateName,
  candidateEmail: _candidateEmail,
  initialEvents,
  collapsible = true,
  className = "",
}: CandidateTimelineProps) {
  const { t, locale } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured
    ? { ...localization, defaultLanguage: locale }
    : { defaultLanguage: locale };

  const isCandidateScope = !applicationId;
  const entityKey = applicationId
    ? `app:${applicationId}`
    : `cand:${candidateId ?? ""}`;

  const [filter, setFilter] = useState<TimelineFilter>("ALL");
  const [visibleCount, setVisibleCount] = useState(TIMELINE_PAGE_SIZE);
  const [serverPage, setServerPage] = useState(1);
  const [pagesByNumber, setPagesByNumber] = useState<
    Record<number, ActivityEvent[]>
  >({});

  useEffect(() => {
    setFilter("ALL");
    setVisibleCount(TIMELINE_PAGE_SIZE);
    setServerPage(1);
    setPagesByNumber({});
  }, [entityKey]);

  const headAppQuery = useApplicationActivities(applicationId, {
    page: 1,
    limit: TIMELINE_SERVER_LIMIT,
  });
  const headCandidateQuery = useCandidateActivities(
    applicationId ? null : candidateId,
    { page: 1, limit: TIMELINE_SERVER_LIMIT },
  );
  const olderAppQuery = useApplicationActivities(
    serverPage > 1 ? applicationId : null,
    { page: serverPage, limit: TIMELINE_SERVER_LIMIT },
  );
  const olderCandidateQuery = useCandidateActivities(
    serverPage > 1 && !applicationId ? candidateId : null,
    { page: serverPage, limit: TIMELINE_SERVER_LIMIT },
  );
  const headQuery = applicationId ? headAppQuery : headCandidateQuery;
  const olderQuery = applicationId ? olderAppQuery : olderCandidateQuery;
  const activeQuery = serverPage > 1 ? olderQuery : headQuery;
  const headData = headQuery.data;
  const olderData = olderQuery.data;

  useEffect(() => {
    if (!headData?.data) return;
    setPagesByNumber((prev) => upsertTimelinePage(prev, 1, headData.data));
  }, [headData?.data]);

  useEffect(() => {
    if (serverPage <= 1 || !olderData?.data) return;
    setPagesByNumber((prev) =>
      upsertTimelinePage(prev, serverPage, olderData.data),
    );
  }, [serverPage, olderData?.data]);

  const events = useMemo(() => {
    const raw =
      Object.keys(pagesByNumber).length > 0
        ? mergeTimelinePages(pagesByNumber)
        : headData?.data?.length
          ? headData.data
          : initialEvents || [];
    return raw.filter((ev) => isVisibleTimelineEvent(ev, isCandidateScope));
  }, [pagesByNumber, headData?.data, initialEvents, isCandidateScope]);

  const totalServerPages = olderData?.totalPages ?? headData?.totalPages ?? 1;
  const totalServerItems = olderData?.total ?? headData?.total ?? events.length;
  const hasMoreServerPages = serverPage < totalServerPages;

  const filteredEvents = useMemo(
    () => events.filter((ev) => matchesTimelineFilter(ev, filter)),
    [events, filter],
  );

  const visibleEvents = useMemo(
    () => filteredEvents.slice(0, visibleCount),
    [filteredEvents, visibleCount],
  );
  const remainingCount = Math.max(
    0,
    filteredEvents.length - visibleEvents.length,
  );

  const handleFilterChange = (nextFilter: TimelineFilter) => {
    setFilter(nextFilter);
    setVisibleCount(TIMELINE_PAGE_SIZE);
  };

  const getEventIcon = (event: ActivityEvent) => {
    const actionKey = getEventActionKey(event);
    switch (actionKey) {
      case "CANDIDATE_CREATED":
        return (
          <UserPlus
            className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
        );
      case "CANDIDATE_RESTORED":
      case "APPLICATION_RESTORED":
        return (
          <RotateCcw
            className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
        );
      case "CANDIDATE_UPDATED":
        return (
          <Pencil
            className="h-4 w-4 text-sky-600 dark:text-sky-400"
            aria-hidden="true"
          />
        );
      case "CANDIDATE_DOCUMENT_UPLOADED":
      case "APPLICATION_DOCUMENT_UPLOADED":
        return (
          <Upload
            className="h-4 w-4 text-indigo-600 dark:text-indigo-400"
            aria-hidden="true"
          />
        );
      case "CANDIDATE_DOCUMENT_DELETED":
      case "APPLICATION_DOCUMENT_DELETED":
      case "APPLICATION_DELETED":
      case "INTERVIEW_CANCELED":
        return (
          <Trash2
            className="h-4 w-4 text-rose-600 dark:text-rose-400"
            aria-hidden="true"
          />
        );
      case "INTERVIEW_RESTORED":
        return (
          <RotateCcw
            className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
        );
      case "APPLICATION_AI_SCORED":
        return (
          <Sparkles
            className="h-4 w-4 text-violet-600 dark:text-violet-400"
            aria-hidden="true"
          />
        );
      default:
        break;
    }

    switch (event.type) {
      case "APPLIED":
        return <FileText className="h-4 w-4 text-sky-600 dark:text-sky-400" />;
      case "STAGE_CHANGED": {
        const targetStage = getStageChangedTarget(event);
        const iconColor = targetStage
          ? getStageInfo(targetStage).textColor
          : "text-purple-600 dark:text-purple-400";
        return (
          <ArrowRightCircle
            className={cn("h-4 w-4", iconColor)}
            aria-hidden="true"
          />
        );
      }
      case "EMAIL_SENT":
        return isFailedEmailEvent(event) ? (
          <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
        ) : (
          <Mail className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        );
      case "INTERVIEW_SCHEDULED":
      case "INTERVIEW_UPDATED":
        return (
          <Calendar className="h-4 w-4 text-amber-600 dark:text-amber-400" />
        );
      case "SCORECARD_SUBMITTED":
        return (
          <Star className="h-4 w-4 text-violet-600 dark:text-violet-400" />
        );
      default:
        return <Clock className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const filterOptions: Array<{ id: TimelineFilter; label: string }> =
    isCandidateScope
      ? [
          { id: "ALL", label: t("common.all") },
          { id: "PROFILE", label: t("timeline.filterProfile") },
          { id: "DOCUMENT", label: t("timeline.filterDocuments") },
          { id: "EMAIL", label: t("timeline.filterEmails") },
          { id: "APPLICATION", label: t("timeline.filterApplications") },
        ]
      : [
          { id: "ALL", label: t("common.all") },
          { id: "EMAIL", label: t("timeline.filterEmails") },
          { id: "INTERVIEW", label: t("timeline.filterInterviews") },
          { id: "STAGE", label: t("timeline.filterStages") },
          { id: "AI", label: t("timeline.filterAi") },
          { id: "DOCUMENT", label: t("timeline.filterDocuments") },
        ];

  const filterCounts = useMemo(() => {
    const counts: Record<TimelineFilter, number> = {
      ALL: events.length,
      EMAIL: 0,
      INTERVIEW: 0,
      STAGE: 0,
      PROFILE: 0,
      DOCUMENT: 0,
      APPLICATION: 0,
      AI: 0,
    };
    for (const ev of events) {
      if (matchesTimelineFilter(ev, "EMAIL")) counts.EMAIL += 1;
      if (matchesTimelineFilter(ev, "INTERVIEW")) counts.INTERVIEW += 1;
      if (matchesTimelineFilter(ev, "STAGE")) counts.STAGE += 1;
      if (matchesTimelineFilter(ev, "PROFILE")) counts.PROFILE += 1;
      if (matchesTimelineFilter(ev, "DOCUMENT")) counts.DOCUMENT += 1;
      if (matchesTimelineFilter(ev, "APPLICATION")) counts.APPLICATION += 1;
      if (matchesTimelineFilter(ev, "AI")) counts.AI += 1;
    }
    return counts;
  }, [events]);

  const filterChips = (
    <div className="flex flex-wrap items-center gap-1.5 max-w-full">
      {filterOptions.map((option) => {
        const isActive = filter === option.id;
        const count = filterCounts[option.id];
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => handleFilterChange(option.id)}
            className={getTimelineFilterChipClass(isActive)}
          >
            <span>{option.label}</span>
            {count > 0 && (
              <CountBadge
                count={count}
                tone={isActive ? "inverted" : "muted"}
                className="px-1"
              />
            )}
          </button>
        );
      })}
    </div>
  );

  const showMoreControl = (remainingCount > 0 || hasMoreServerPages) && (
    <div className="flex justify-center pt-1">
      <AppButton
        type="button"
        variant="outline"
        disabled={activeQuery.isFetching}
        onClick={() => {
          if (remainingCount > 0) {
            setVisibleCount((prev) => prev + TIMELINE_PAGE_SIZE);
          } else if (hasMoreServerPages) {
            setServerPage((prev) => prev + 1);
            setVisibleCount((prev) => prev + TIMELINE_PAGE_SIZE);
          }
        }}
      >
        {t("timeline.showMore", {
          count:
            remainingCount > 0
              ? remainingCount
              : Math.max(1, totalServerItems - events.length),
        })}
      </AppButton>
    </div>
  );

  const errorBanner = activeQuery.isError && (
    <div
      role="alert"
      className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive flex flex-col items-center gap-2.5 text-center"
    >
      <span>{t("timeline.loadError")}</span>
      <AppButton
        type="button"
        variant="outline"
        onClick={() => void activeQuery.refetch()}
      >
        {t("common.retry")}
      </AppButton>
    </div>
  );

  const timelineBody =
    headQuery.isLoading && events.length === 0 ? (
      <LoadingSpinner />
    ) : filteredEvents.length === 0 ? (
      <div className="space-y-3">
        {errorBanner || (
          <EmptySectionState icon={Clock} title={t("timeline.noEvents")} />
        )}
        {showMoreControl}
      </div>
    ) : (
      <div className="space-y-4">
        <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
          {visibleEvents.map((event) => {
            const { title, description } = buildLocalizedTimelineEvent(event, {
              candidateName,
              locOverrides,
              t,
            });
            const formattedTimestamp = formatTimelineTimestamp(
              event,
              locOverrides,
            );
            const actor = resolveTimelineEventActor(event, t);
            const meta = (event.metadata || {}) as Record<string, unknown>;
            const importLabel = getImportSourceLabel(event, t);
            const emailFailed = isFailedEmailEvent(event);
            const rejectionReason =
              typeof meta.rejectionReason === "string"
                ? meta.rejectionReason.trim()
                : "";
            const subStageName =
              typeof meta.stageName === "string" ? meta.stageName.trim() : "";
            const isReopened = meta.reopened === true;
            return (
              <div key={event.id} className="relative group">
                <div className="absolute -left-6 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-card ring-4 ring-card border border-border shadow-2xs">
                  {getEventIcon(event)}
                </div>

                <div className="rounded-xl border border-border bg-background/40 text-card-foreground p-3 sm:p-4 hover:border-ring/40 transition-colors">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-semibold text-foreground">
                        {title}
                      </span>
                      {importLabel && (
                        <StatusBadge tone="outline">{importLabel}</StatusBadge>
                      )}
                      {emailFailed && (
                        <StatusBadge className="bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20">
                          {t("timeline.emailFailedBadge")}
                        </StatusBadge>
                      )}
                      {isReopened && (
                        <StatusBadge tone="info">
                          {t("timeline.reopenedBadge")}
                        </StatusBadge>
                      )}
                      {formattedTimestamp && (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formattedTimestamp}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-foreground/90 leading-relaxed break-words">
                      {description}
                    </p>
                    {subStageName && (
                      <p className="text-xs text-muted-foreground">
                        {t("timeline.subStageLabel", { stage: subStageName })}
                      </p>
                    )}
                    {rejectionReason && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        {t("timeline.rejectionReasonLabel", {
                          reason: rejectionReason,
                        })}
                      </p>
                    )}
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5">
                      <User className="h-3 w-3 text-muted-foreground" />
                      <span>{t("timeline.performedBy")}:</span>
                      <strong className="font-semibold text-foreground">
                        {actor.name}
                      </strong>
                      {actor.roleLabel && (
                        <span className="text-xs text-muted-foreground">
                          ({actor.roleLabel})
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {errorBanner}
        {showMoreControl}
      </div>
    );

  return (
    <ApplicationSectionCard
      icon={Clock}
      title={t("timeline.title")}
      collapsible={collapsible}
      testId="candidate-timeline-section"
      className={className}
    >
      <div className="space-y-3">
        {filterChips}
        {timelineBody}
      </div>
    </ApplicationSectionCard>
  );
}
