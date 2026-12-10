"use client";

import { useState } from "react";
import {
  Briefcase,
  CalendarPlus,
  Clock,
  Mail,
  Pencil,
  Trash2,
  User,
} from "lucide-react";
import { isStageEligibleForInterview } from "@haihire/shared";
import { getCandidateDisplayName, normalizeEmailAddress } from "@/lib/utils";
import {
  canEditInterviewScorecard,
  canMutateInterviewSchedule,
  isInterviewUpcoming,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import { useAuth } from "@/context/auth-context";
import {
  InterviewAwaitingBadge,
  InterviewDateTime,
  InterviewFormatBadge,
  InterviewLocationLine,
  InterviewRateButton,
  InterviewRatingBadge,
  InterviewRecommendationBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import { useLocalization } from "@/components/providers";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import type { Application, Job } from "@/types";

interface InterviewsTableRowProps {
  app: Application;
  job?: Job;
  currentInterview?: ScheduledInterviewInfo;
  allInterviews: ScheduledInterviewInfo[];
  isExpanded: boolean;
  onToggleExpand: () => void;
  visibleColumns?: {
    candidate?: boolean;
    job?: boolean;
    schedule?: boolean;
    interviewer?: boolean;
    status?: boolean;
    rating?: boolean;
  };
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

export function InterviewsTableRow({
  app,
  job,
  currentInterview,
  allInterviews,
  isExpanded,
  onToggleExpand,
  visibleColumns,
  onOpenScheduleModal,
  onOpenScorecard,
  onNavigateToPipeline,
  onCancelInterview,
  onResendInvitation,
  canEdit = true,
  canCreate,
  canUpdate,
  canResend = Boolean(onResendInvitation),
}: InterviewsTableRowProps) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const canSubmitScorecard = useHasPermission("interview:scorecard_submit");
  const effectiveCanCreate = canCreate ?? canEdit;
  const effectiveCanUpdate = canUpdate ?? canEdit;
  const displayName = getCandidateDisplayName(app, locOverrides);
  const candidateEmail = normalizeEmailAddress(
    app.candidateEmail ?? app.candidate?.email,
  );
  const [nowMs] = useState(() => Date.now());
  const isCurrentInterviewUpcoming = Boolean(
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
  const canResendCurrent = Boolean(
    canResend &&
    currentInterview &&
    candidateEmail &&
    isCurrentInterviewUpcoming &&
    canMutateCurrentInterview &&
    onResendInvitation,
  );
  const canCancelCurrent = Boolean(
    currentInterview && onCancelInterview && canMutateCurrentInterview,
  );

  return (
    <tr className="hover:bg-muted/50 transition-colors">
      {/* 1. Candidate Info */}
      <td className="py-3.5 px-4 align-middle max-w-[200px]">
        <button
          type="button"
          className="flex items-center pr-2 min-w-0 w-full cursor-pointer group/cand text-left"
          onClick={() => {
            if (job) {
              onNavigateToPipeline(job.id, app.id, app.stage);
            }
          }}
          title={t("interviews.viewCandidateInPipeline")}
          aria-label={`${t("interviews.viewCandidateInPipeline")}: ${displayName}`}
        >
          <div className="min-w-0 w-full">
            <p className="font-bold text-foreground truncate group-hover/cand:text-primary group-hover/cand:underline transition-colors">
              {displayName}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {app.candidateEmail}
            </p>
          </div>
        </button>
      </td>

      {/* 2. Job Position */}
      {visibleColumns?.job !== false && (
        <td className="py-3.5 px-4 align-middle max-w-[220px]">
          <div className="pr-2 min-w-0">
            <div
              className="flex items-center gap-1.5 font-semibold text-foreground min-w-0"
              title={job?.title || t("interviews.defaultJob")}
            >
              <Briefcase className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="truncate">
                {job?.title || t("interviews.defaultJob")}
              </span>
            </div>
            <p className="text-xs text-muted-foreground truncate pl-5">
              {job?.department || t("interviews.defaultDepartment")}
            </p>
          </div>
        </td>
      )}

      {/* 3. Schedule & Format */}
      {visibleColumns?.schedule !== false && (
        <td className="py-3.5 px-4 align-middle max-w-[260px]">
          <div className="pr-2 min-w-0">
            {currentInterview ? (
              <div className="space-y-1">
                <InterviewDateTime
                  scheduledAt={currentInterview.scheduledAt}
                  showRelativeBadge
                />
                <div className="flex items-center flex-wrap gap-1.5 pt-0.5">
                  <InterviewFormatBadge interview={currentInterview} />
                </div>
                <InterviewLocationLine
                  interview={currentInterview}
                  showLabel={false}
                  className="pt-0.5 text-xs"
                />
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium text-xs bg-amber-50/80 dark:bg-amber-950/30 px-2 py-1 rounded-lg border border-amber-200/60 dark:border-amber-900/40">
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{t("interviews.notScheduledYet")}</span>
              </div>
            )}
          </div>
        </td>
      )}

      {/* 4. Interviewer */}
      {visibleColumns?.interviewer !== false && (
        <td className="py-3.5 px-4 align-middle max-w-[160px]">
          <div className="pr-2 min-w-0">
            {currentInterview ? (
              <div
                className="flex items-center gap-1.5 text-foreground font-medium min-w-0"
                title={currentInterview.interviewer}
              >
                <User
                  className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">{currentInterview.interviewer}</span>
              </div>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </div>
        </td>
      )}

      {/* 5. Interview Round (Combined Round + Type badge) */}
      {visibleColumns?.status !== false && (
        <td className="py-3.5 px-4 text-left align-middle">
          <div className="flex flex-col items-start justify-center gap-1.5">
            {currentInterview ? (
              <InterviewRoundBadge
                interview={currentInterview}
                expandable={
                  allInterviews.length > 1
                    ? {
                        count: allInterviews.length,
                        isExpanded,
                        onToggle: onToggleExpand,
                      }
                    : undefined
                }
              />
            ) : (
              <InterviewAwaitingBadge />
            )}
          </div>
        </td>
      )}

      {/* 6. Rating / Scorecard */}
      {visibleColumns?.rating !== false && (
        <td className="py-3.5 px-4 text-left align-middle">
          {currentInterview?.scorecard ? (
            <div className="flex flex-col items-start justify-center gap-1">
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
          ) : currentInterview &&
            canEditInterviewScorecard({
              userId: user?.id,
              interviewerId: currentInterview.interviewerId,
              hasSubmitPermission: canSubmitScorecard,
              applicationStage: app.stage,
            }) ? (
            <InterviewRateButton
              onClick={() => onOpenScorecard(app, currentInterview)}
              ariaLabel={`${t("interviews.rateNow")} - ${displayName}`}
            />
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </td>
      )}

      {/* 7. Actions */}
      <td className="py-3.5 px-4 text-right align-middle whitespace-nowrap">
        {canResendCurrent || canMutateSchedule || canCancelCurrent ? (
          <div className="flex items-center justify-end gap-1.5">
            {canResendCurrent && currentInterview && onResendInvitation && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onResendInvitation(app, currentInterview);
                }}
                className="h-8 w-8 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title={t("interviews.resendInvitation")}
                aria-label={`${t("interviews.resendInvitation")} - ${displayName}`}
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {canMutateSchedule && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenScheduleModal(app, undefined, currentInterview);
                }}
                className="h-8 w-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title={
                  allInterviews.length > 0
                    ? t("interviews.editSchedule")
                    : t("interviews.scheduleNow")
                }
                aria-label={
                  allInterviews.length > 0
                    ? `${t("interviews.editSchedule")} - ${displayName}`
                    : `${t("interviews.scheduleNow")} - ${displayName}`
                }
              >
                {allInterviews.length > 0 ? (
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            )}
            {canCancelCurrent && currentInterview && onCancelInterview && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCancelInterview(app, currentInterview);
                }}
                className="h-8 w-8 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title={t("interviews.cancelThisSchedule")}
                aria-label={`${t("interviews.cancelThisSchedule")} - ${displayName}`}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
    </tr>
  );
}
