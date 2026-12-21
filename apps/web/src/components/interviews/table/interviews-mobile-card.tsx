"use client";

import { useState } from "react";
import {
  Briefcase,
  CalendarPlus,
  ChevronDown,
  FileText,
  Mail,
  Pencil,
  Trash2,
  User,
} from "lucide-react";
import { isStageEligibleForInterview } from "@haihire/shared";
import {
  MobileOverflowMenu,
  type MobileOverflowAction,
} from "@/components/shared";
import {
  InterviewAwaitingBadge,
  InterviewDateTime,
  InterviewFormatBadge,
  InterviewHistoryCard,
  InterviewLocationLine,
  InterviewRateButton,
  InterviewRatingBadge,
  InterviewRecommendationBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import { useLocalization } from "@/components/providers";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import {
  canEditInterviewScorecard,
  canMutateInterviewSchedule,
  isInterviewUpcoming,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import { useAuth } from "@/context/auth-context";
import { getCandidateDisplayName, normalizeEmailAddress } from "@/lib/utils";
import type { Application, Job } from "@/types";

export interface InterviewsMobileCardProps {
  app: Application;
  job?: Job;
  currentInterview?: ScheduledInterviewInfo;
  allInterviews: ScheduledInterviewInfo[];
  previousInterviews: ScheduledInterviewInfo[];
  isExpanded: boolean;
  onToggleExpand: () => void;
  onOpenScheduleModal: (
    app: Application,
    dateStr?: string,
    interview?: ScheduledInterviewInfo,
  ) => void;
  onOpenScorecard: (
    app: Application,
    interview: ScheduledInterviewInfo,
  ) => void;
  onNavigateToPipeline: (
    jobId: string,
    applicationId?: string,
    stage?: string,
  ) => void;
  onCancelInterview?: (
    app: Application,
    interview: ScheduledInterviewInfo,
  ) => void;
  onResendInvitation?: (
    app: Application,
    interview: ScheduledInterviewInfo,
  ) => void;
  canEdit?: boolean;
  canCreate?: boolean;
  canUpdate?: boolean;
  canResend?: boolean;
}

export function InterviewsMobileCard({
  app,
  job,
  currentInterview,
  allInterviews,
  previousInterviews,
  isExpanded,
  onToggleExpand,
  onOpenScheduleModal,
  onOpenScorecard,
  onNavigateToPipeline,
  onCancelInterview,
  onResendInvitation,
  canEdit = true,
  canCreate,
  canUpdate,
  canResend = Boolean(onResendInvitation),
}: InterviewsMobileCardProps) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const canSubmitScorecard = useHasPermission("interview:scorecard_submit");
  const [nowMs] = useState(() => Date.now());
  const effectiveCanCreate = canCreate ?? canEdit;
  const effectiveCanUpdate = canUpdate ?? canEdit;

  const displayName = getCandidateDisplayName(app, locOverrides);
  const candidateEmail = normalizeEmailAddress(
    app.candidateEmail ?? app.candidate?.email,
  );
  const isUpcoming = Boolean(
    currentInterview?.id &&
    isInterviewUpcoming(currentInterview.scheduledAt, nowMs),
  );
  const canMutateCurrentInterview = currentInterview
    ? canMutateInterviewSchedule({
        hasScorecard: Boolean(currentInterview.scorecard),
        applicationStage: app.stage,
      })
    : true;
  const canScheduleStage =
    allInterviews.length > 0 || isStageEligibleForInterview(app.stage);
  const canMutateSchedule =
    allInterviews.length > 0
      ? effectiveCanUpdate && canMutateCurrentInterview
      : effectiveCanCreate && canScheduleStage;

  const overflowActions: MobileOverflowAction[] = [
    ...(app.id
      ? [
          {
            id: "view-application",
            label: t("applications.viewApplication"),
            icon: FileText,
            href: `/applications/${app.id}`,
          },
        ]
      : []),
    ...(canMutateSchedule
      ? [
          {
            id: "schedule",
            label:
              allInterviews.length > 0
                ? t("interviews.editSchedule")
                : t("interviews.scheduleNow"),
            icon: allInterviews.length > 0 ? Pencil : CalendarPlus,
            onSelect: () =>
              onOpenScheduleModal(app, undefined, currentInterview),
          },
        ]
      : []),
    ...(canResend &&
    currentInterview &&
    candidateEmail &&
    isUpcoming &&
    canMutateCurrentInterview &&
    onResendInvitation
      ? [
          {
            id: "resend",
            label: t("interviews.resendInvitation"),
            icon: Mail,
            onSelect: () => onResendInvitation(app, currentInterview),
          },
        ]
      : []),
    ...(currentInterview && canMutateCurrentInterview && onCancelInterview
      ? [
          {
            id: "cancel",
            label: t("interviews.cancelThisSchedule"),
            icon: Trash2,
            destructive: true,
            onSelect: () => onCancelInterview(app, currentInterview),
          },
        ]
      : []),
  ];

  return (
    <div className="p-3.5 space-y-3 bg-card text-card-foreground">
      {/* Header: Candidate Info + Top-Right Overflow Menu + Dedicated Round Row */}
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            className="flex items-center min-w-0 flex-1 text-left cursor-pointer"
            onClick={() => {
              if (job) onNavigateToPipeline(job.id, app.id, app.stage);
            }}
          >
            <div className="min-w-0 w-full">
              <p className="font-bold text-sm text-foreground truncate">
                {displayName}
              </p>
              {candidateEmail && (
                <p className="text-xs text-muted-foreground truncate">
                  {candidateEmail}
                </p>
              )}
            </div>
          </button>

          <MobileOverflowMenu
            visibility="always"
            size="sm"
            ariaLabel={t("common.actions")}
            actions={overflowActions}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {currentInterview ? (
            <InterviewRoundBadge
              interview={currentInterview}
              className="whitespace-normal break-words"
            />
          ) : (
            <InterviewAwaitingBadge />
          )}
        </div>
      </div>

      {/* Job + Schedule Info */}
      <div className="rounded-lg bg-muted/40 border border-border p-2.5 space-y-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-foreground min-w-0">
          <Briefcase
            className="h-3.5 w-3.5 text-primary shrink-0"
            aria-hidden="true"
          />
          <span className="truncate">
            {job?.title || t("interviews.defaultJob")}
          </span>
        </div>

        {currentInterview && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <InterviewDateTime
                scheduledAt={currentInterview.scheduledAt}
                showRelativeBadge
              />
              <InterviewFormatBadge interview={currentInterview} />
            </div>

            <InterviewLocationLine
              interview={currentInterview}
              showLabel={false}
            />

            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground pt-1.5 border-t border-border/60">
              <span className="inline-flex items-center gap-1 min-w-0 truncate">
                <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{currentInterview.interviewer}</span>
              </span>
              {currentInterview.scorecard ? (
                <div className="inline-flex items-center gap-1 shrink-0">
                  <InterviewRatingBadge
                    rating={currentInterview.scorecard.overallRating}
                    onClick={() => onOpenScorecard(app, currentInterview)}
                    title={t("interviews.scorecardTooltip")}
                    ariaLabel={`${t("interviews.scorecardTooltip")} - ${displayName}`}
                  />
                  <InterviewRecommendationBadge
                    recommendation={currentInterview.scorecard.recommendation}
                  />
                </div>
              ) : canEditInterviewScorecard({
                  userId: user?.id,
                  interviewerId: currentInterview.interviewerId,
                  hasSubmitPermission: canSubmitScorecard,
                  applicationStage: app.stage,
                }) ? (
                <InterviewRateButton
                  onClick={() => onOpenScorecard(app, currentInterview)}
                  ariaLabel={`${t("interviews.rateNow")} - ${displayName}`}
                />
              ) : null}
            </div>
          </>
        )}
      </div>

      {/* Previous Rounds Expand Trigger */}
      {previousInterviews.length > 0 && (
        <div className="flex items-center">
          <button
            type="button"
            onClick={onToggleExpand}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-secondary text-secondary-foreground text-xs font-semibold cursor-pointer shrink-0"
          >
            <span>
              {t("interviews.previousRoundsCount", {
                count: previousInterviews.length,
              })}
            </span>
            <ChevronDown
              className={`h-3 w-3 transition-transform ${isExpanded ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      )}

      {isExpanded && previousInterviews.length > 0 && (
        <div className="pt-2 border-t border-border space-y-2">
          {previousInterviews.map((prev, idx) => (
            <InterviewHistoryCard
              key={prev.id || `${prev.scheduledAt}-${idx}`}
              interview={prev}
              variant="subtle"
            />
          ))}
        </div>
      )}
    </div>
  );
}
