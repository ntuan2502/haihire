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
} from "lucide-react";
import { type ActivityEvent } from "@/lib/email-templates";
import { getOrgRoleLabel } from "@/lib/roles";
import { getStageInfo } from "@/lib/stages";
import { cn, formatDate, formatDateTime, formatTime } from "@/lib/utils";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers";
import { AppButton } from "@/components/shared";
import { ApplicationSectionCard } from "@/components/applications/detail/application-section-card";

import {
  useApplicationActivities,
  useCandidateActivities,
} from "@/hooks/use-queries";

type TimelineFilter = "ALL" | "EMAIL" | "INTERVIEW" | "STAGE";

const TIMELINE_PAGE_SIZE = 15;
const HIDDEN_TIMELINE_SUBTYPES = new Set([
  "PII_READ",
  "VIEW_PROFILE",
  "DOCUMENT_DOWNLOADED",
  "DOWNLOAD_DOCUMENT",
]);

function isMilestoneTimelineEvent(event: ActivityEvent): boolean {
  const meta = (event.metadata || {}) as Record<string, unknown>;
  const subType = String(meta.subType || meta.action || meta.accessType || "");
  if (HIDDEN_TIMELINE_SUBTYPES.has(subType)) {
    return false;
  }
  if (event.type === "NOTE_ADDED" && meta.action !== "APPLICATION_DELETED") {
    return false;
  }
  return true;
}

function getStageChangedTarget(event: ActivityEvent): string | null {
  if (event.type !== "STAGE_CHANGED") return null;
  const meta = (event.metadata || {}) as Record<string, unknown>;
  if (typeof meta.toStage !== "string" || !meta.toStage.trim()) {
    return null;
  }
  return meta.toStage.trim().toUpperCase();
}

function getTimelineFilterChipClass(isActive: boolean): string {
  return isActive
    ? "px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer bg-primary text-primary-foreground shadow-xs"
    : "px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground";
}

interface CandidateTimelineProps {
  candidateId?: string;
  applicationId?: string;
  candidateName?: string;
  candidateEmail?: string;
  initialEvents?: ActivityEvent[];
  embedded?: boolean;
  className?: string;
}

export function CandidateTimeline({
  candidateId,
  applicationId,
  candidateName: _candidateName,
  candidateEmail: _candidateEmail,
  initialEvents,
  embedded = false,
  className = "",
}: CandidateTimelineProps) {
  const { t, locale } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured
    ? { ...localization, defaultLanguage: locale }
    : { defaultLanguage: locale };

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

  // Use real backend activities, or initial events, filtering out noisy audit/note rows
  const events = useMemo(() => {
    const raw =
      remoteActivities?.data && remoteActivities.data.length > 0
        ? remoteActivities.data
        : initialEvents || [];
    return raw.filter(isMilestoneTimelineEvent);
  }, [remoteActivities, initialEvents]);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (filter === "EMAIL") return ev.type === "EMAIL_SENT";
      if (filter === "INTERVIEW")
        return (
          ev.type === "INTERVIEW_SCHEDULED" ||
          ev.type === "INTERVIEW_UPDATED" ||
          ev.type === "SCORECARD_SUBMITTED"
        );
      if (filter === "STAGE")
        return ev.type === "STAGE_CHANGED" || ev.type === "APPLIED";
      return true;
    });
  }, [events, filter]);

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

  const getBadgeClass = (event: ActivityEvent) => {
    switch (event.type) {
      case "APPLIED":
        return getStageInfo("APPLIED").badgeBg;
      case "STAGE_CHANGED": {
        const targetStage = getStageChangedTarget(event);
        return targetStage
          ? getStageInfo(targetStage).badgeBg
          : "bg-purple-50 border-purple-200 text-purple-700 dark:bg-purple-950/50 dark:border-purple-900/50 dark:text-purple-300";
      }
      case "EMAIL_SENT":
        return "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-900/50 dark:text-emerald-300";
      case "INTERVIEW_SCHEDULED":
      case "INTERVIEW_UPDATED":
        return "bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/50 dark:border-amber-900/50 dark:text-amber-300";
      case "SCORECARD_SUBMITTED":
        return "bg-violet-50 border-violet-200 text-violet-700 dark:bg-violet-950/50 dark:border-violet-900/50 dark:text-violet-300";
      default:
        return "bg-secondary border-border text-secondary-foreground";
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
    const subType = (meta.subType || meta.action || meta.accessType) as
      string | undefined;
    const eventKey = subType || event.type;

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

  const filterChips = (
    <div className="flex items-center gap-1.5 flex-wrap">
      <button
        type="button"
        onClick={() => handleFilterChange("ALL")}
        className={getTimelineFilterChipClass(filter === "ALL")}
      >
        {t("timeline.allEvents")}
      </button>
      <button
        type="button"
        onClick={() => handleFilterChange("EMAIL")}
        className={getTimelineFilterChipClass(filter === "EMAIL")}
      >
        {t("timeline.filterEmails")}
      </button>
      <button
        type="button"
        onClick={() => handleFilterChange("INTERVIEW")}
        className={getTimelineFilterChipClass(filter === "INTERVIEW")}
      >
        {t("timeline.filterInterviews")}
      </button>
      <button
        type="button"
        onClick={() => handleFilterChange("STAGE")}
        className={getTimelineFilterChipClass(filter === "STAGE")}
      >
        {t("timeline.filterStages")}
      </button>
    </div>
  );

  const timelineBody =
    filteredEvents.length === 0 ? (
      embedded ? (
        <div className="flex flex-col items-center justify-center py-10 text-center space-y-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-1">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h4 className="text-xs font-semibold text-foreground">
            {t("timeline.noEvents")}
          </h4>
          <p className="text-xs text-muted-foreground max-w-sm">
            {t("timeline.noEventsDesc")}
          </p>
        </div>
      ) : (
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          {t("timeline.noEventsDesc")}
        </p>
      )
    ) : (
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground">
          {t("timeline.subtitle")}
        </p>
        <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
          {visibleEvents.map((event) => {
            const { title, description } = getLocalizedTimelineEvent(event);
            const formattedTimestamp = getFormattedTimestamp(event);
            return (
              <div key={event.id} className="relative group">
                {/* Node icon */}
                <div className="absolute -left-6 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-card ring-4 ring-card border border-border shadow-2xs">
                  {getEventIcon(event)}
                </div>

                {/* Event Card */}
                <div className="rounded-xl border border-border bg-background/40 text-card-foreground p-3 sm:p-4 hover:border-ring/40 transition-colors">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold border ${getBadgeClass(
                          event,
                        )}`}
                      >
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

                  {/* Actor Footer */}
                  <div className="mt-2.5 pt-2 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5">
                      <User className="h-3 w-3 text-muted-foreground" />
                      <span>{t("timeline.performedBy")}:</span>
                      <strong className="font-semibold text-foreground">
                        {event.actorName}
                      </strong>
                      {event.actorRole && (
                        <span className="text-xs text-muted-foreground">
                          ({getOrgRoleLabel(event.actorRole, t)})
                        </span>
                      )}
                    </span>
                  </div>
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
              size="sm"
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

  if (embedded) {
    return (
      <div
        data-testid="candidate-timeline-section"
        className={cn("space-y-4", className)}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {filterChips}
          <span className="text-xs text-muted-foreground tabular-nums">
            {filteredEvents.length > 0
              ? t("timeline.eventsCount", { count: filteredEvents.length })
              : t("timeline.noEvents")}
          </span>
        </div>
        {timelineBody}
      </div>
    );
  }

  return (
    <ApplicationSectionCard
      icon={Clock}
      title={t("timeline.title")}
      statusMeta={
        <span className="text-xs text-muted-foreground">
          {filteredEvents.length > 0
            ? t("timeline.eventsCount", { count: filteredEvents.length })
            : t("timeline.noEvents")}
        </span>
      }
      headerActions={filterChips}
      collapsible
      bodyDivider={filteredEvents.length === 0}
      testId="candidate-timeline-section"
      className={className}
    >
      {timelineBody}
    </ApplicationSectionCard>
  );
}
