"use client";

import { useState, useMemo } from "react";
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
} from "lucide-react";
import { type ActivityEvent } from "@/lib/email-templates";
import { getOrgRoleLabel } from "@/lib/roles";
import { getStageInfo } from "@/lib/stages";
import { cn, formatDate, formatDateTime, formatTime } from "@/lib/utils";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers";
import { AppButton, CountBadge, EmptySectionState } from "@/components/shared";
import { ApplicationSectionCard } from "@/components/applications/detail/application-section-card";
import {
  useApplicationActivities,
  useCandidateActivities,
} from "@/hooks/use-queries";
import {
  TIMELINE_PAGE_SIZE,
  getEventActionKey,
  getStageChangedTarget,
  getTimelineFilterChipClass,
  isVisibleTimelineEvent,
  localizeChangedFields,
  matchesTimelineFilter,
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

  const { data: appActivities } = useApplicationActivities(applicationId, {
    limit: 100,
  });
  const { data: candidateActivities } = useCandidateActivities(
    applicationId ? null : candidateId,
    { limit: 100 },
  );
  const remoteActivities = applicationId ? appActivities : candidateActivities;

  const [filter, setFilter] = useState<TimelineFilter>("ALL");
  const [visibleCount, setVisibleCount] = useState(TIMELINE_PAGE_SIZE);

  const events = useMemo(() => {
    const raw =
      remoteActivities?.data && remoteActivities.data.length > 0
        ? remoteActivities.data
        : initialEvents || [];
    return raw.filter((ev) => isVisibleTimelineEvent(ev, isCandidateScope));
  }, [remoteActivities, initialEvents, isCandidateScope]);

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
        return (
          <Upload
            className="h-4 w-4 text-indigo-600 dark:text-indigo-400"
            aria-hidden="true"
          />
        );
      case "CANDIDATE_DOCUMENT_DELETED":
      case "APPLICATION_DELETED":
        return (
          <Trash2
            className="h-4 w-4 text-rose-600 dark:text-rose-400"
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
        return (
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

  const getFormattedTimestamp = (event: ActivityEvent): string => {
    const rawCreatedAt = (event as { createdAt?: string }).createdAt;
    if (rawCreatedAt) {
      return formatDateTime(rawCreatedAt, locOverrides, {
        includeSeconds: true,
      });
    }
    if (event.timestamp && /^\d{4}-\d{2}-\d{2}/.test(event.timestamp)) {
      return formatDateTime(event.timestamp, locOverrides, {
        includeSeconds: true,
      });
    }
    return event.timestamp || "";
  };

  const getLocalizedTimelineEvent = (event: ActivityEvent) => {
    const meta = (event.metadata || {}) as Record<string, unknown>;
    const eventKey = getEventActionKey(event) || event.type;

    let fromStageLabel = meta.fromStage ? String(meta.fromStage) : "";
    let toStageLabel = meta.toStage ? String(meta.toStage) : "";
    if (fromStageLabel) {
      const stageKey = `pipeline.stages.${fromStageLabel.toLowerCase()}`;
      const trans = t(stageKey);
      if (trans && trans !== stageKey) fromStageLabel = trans;
    }
    if (toStageLabel) {
      const stageKey = `pipeline.stages.${toStageLabel.toLowerCase()}`;
      const trans = t(stageKey);
      if (trans && trans !== stageKey) toStageLabel = trans;
    }

    const scheduledIso = meta.scheduledAt ? String(meta.scheduledAt) : "";
    const resolvedDate =
      (meta.date as string) ||
      (scheduledIso ? formatDate(scheduledIso, "numeric", locOverrides) : "");
    const resolvedTime =
      (meta.time as string) ||
      (scheduledIso ? formatTime(scheduledIso, locOverrides) : "");

    const interpolationParams: Record<string, string | number> = {
      userName:
        (meta.userName as string) ||
        event.actorName ||
        getOrgRoleLabel("RECRUITER", t),
      interviewer:
        (meta.interviewer as string) ||
        event.actorName ||
        getOrgRoleLabel("INTERVIEWER", t),
      fromStage: fromStageLabel,
      toStage: toStageLabel,
      recipientName: (meta.recipientName as string) || event.actorName || "",
      recipientEmail: (meta.recipientEmail as string) || "",
      round: Number(meta.round) || 1,
      time: resolvedTime,
      date: resolvedDate,
      jobTitle: (meta.jobTitle as string) || "",
      fileName: (meta.fileName as string) || "",
      subject: (meta.subject as string) || "",
      candidateName: (meta.candidateName as string) || candidateName || "",
      fields: localizeChangedFields(meta.changedFields, t),
    };

    const titleKey = `timeline.events.${eventKey}_title`;
    const descKey = `timeline.events.${eventKey}_desc`;

    const localizedTitle = t(titleKey, interpolationParams);
    const localizedDesc = t(descKey, interpolationParams);

    return {
      title:
        localizedTitle && localizedTitle !== titleKey
          ? localizedTitle
          : event.title,
      description:
        localizedDesc && localizedDesc !== descKey
          ? localizedDesc
          : event.description,
    };
  };

  const filterOptions: Array<{ id: TimelineFilter; label: string }> =
    isCandidateScope
      ? [
          { id: "ALL", label: t("common.all") },
          { id: "PROFILE", label: t("timeline.filterProfile") },
          { id: "DOCUMENT", label: t("timeline.filterDocuments") },
          { id: "APPLICATION", label: t("timeline.filterApplications") },
        ]
      : [
          { id: "ALL", label: t("common.all") },
          { id: "EMAIL", label: t("timeline.filterEmails") },
          { id: "INTERVIEW", label: t("timeline.filterInterviews") },
          { id: "STAGE", label: t("timeline.filterStages") },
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
    };
    for (const ev of events) {
      if (matchesTimelineFilter(ev, "EMAIL")) counts.EMAIL += 1;
      if (matchesTimelineFilter(ev, "INTERVIEW")) counts.INTERVIEW += 1;
      if (matchesTimelineFilter(ev, "STAGE")) counts.STAGE += 1;
      if (matchesTimelineFilter(ev, "PROFILE")) counts.PROFILE += 1;
      if (matchesTimelineFilter(ev, "DOCUMENT")) counts.DOCUMENT += 1;
      if (matchesTimelineFilter(ev, "APPLICATION")) counts.APPLICATION += 1;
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

  const timelineBody =
    filteredEvents.length === 0 ? (
      <EmptySectionState icon={Clock} title={t("timeline.noEvents")} />
    ) : (
      <div className="space-y-4">
        <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
          {visibleEvents.map((event) => {
            const { title, description } = getLocalizedTimelineEvent(event);
            const formattedTimestamp = getFormattedTimestamp(event);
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
                      {formattedTimestamp && (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formattedTimestamp}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-foreground/90 leading-relaxed break-words">
                      {description}
                    </p>
                  </div>

                  {(() => {
                    const isSystemActor =
                      event.actorRole?.trim().toUpperCase() === "SYSTEM" ||
                      (!event.actorRole &&
                        event.actorName?.trim().toLowerCase() === "system");
                    const displayActorName = isSystemActor
                      ? t("settings.auditLog.systemActor")
                      : event.actorName;
                    return (
                      <div className="mt-2.5 pt-2 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                        <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5">
                          <User className="h-3 w-3 text-muted-foreground" />
                          <span>{t("timeline.performedBy")}:</span>
                          <strong className="font-semibold text-foreground">
                            {displayActorName}
                          </strong>
                          {!isSystemActor && event.actorRole && (
                            <span className="text-xs text-muted-foreground">
                              ({getOrgRoleLabel(event.actorRole, t)})
                            </span>
                          )}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>
            );
          })}
        </div>

        {remainingCount > 0 && (
          <div className="flex justify-center pt-1">
            <AppButton
              type="button"
              variant="outline"
              onClick={() =>
                setVisibleCount((prev) => prev + TIMELINE_PAGE_SIZE)
              }
            >
              {t("timeline.showMore", { count: remainingCount })}
            </AppButton>
          </div>
        )}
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
