"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Mail,
  Pencil,
  Star,
  Trash2,
  User,
} from "lucide-react";
import {
  AppButton,
  MobileOverflowMenu,
  type MobileOverflowAction,
} from "@/components/shared";
import {
  InterviewDateTime,
  InterviewFormatBadge,
  InterviewLocationLine,
  InterviewRecommendationBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import {
  formatInterviewRoundLabel,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import { useI18n } from "@/i18n";

export interface InterviewScheduleCardProps {
  interview: ScheduledInterviewInfo;
  index: number;
  canCancel: boolean;
  canResend: boolean;
  canUpdate: boolean;
  canOpenScorecard: boolean;
  defaultCollapsed?: boolean;
  onRequestCancel: (interview: ScheduledInterviewInfo) => void;
  onRequestResend: (interview: ScheduledInterviewInfo) => void;
  onRequestEdit: (interview: ScheduledInterviewInfo) => void;
  onRequestScorecard: (interview: ScheduledInterviewInfo) => void;
}

/**
 * Collapsible interview schedule card with desktop inline actions
 * and a compact mobile overflow menu (`⋮`) in the card header.
 */
export function InterviewScheduleCard({
  interview,
  index,
  canCancel,
  canResend,
  canUpdate,
  canOpenScorecard,
  defaultCollapsed = false,
  onRequestCancel,
  onRequestResend,
  onRequestEdit,
  onRequestScorecard,
}: InterviewScheduleCardProps) {
  const { t } = useI18n();
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);

  const roundLabel = formatInterviewRoundLabel(interview, t);
  const editLabel =
    index === 0 ? t("interviews.editScheduleBtn") : t("interviews.updateBtn");
  const scorecardLabel = interview.scorecard
    ? t("interviews.viewEvaluation")
    : t("interviews.scorecardAction");

  const mobileActions: MobileOverflowAction[] = [];
  if (canOpenScorecard) {
    mobileActions.push({
      id: "scorecard",
      label: scorecardLabel,
      icon: Star,
      onSelect: () => onRequestScorecard(interview),
    });
  }
  if (canUpdate) {
    mobileActions.push({
      id: "edit",
      label: editLabel,
      icon: Pencil,
      onSelect: () => onRequestEdit(interview),
    });
  }
  if (canResend) {
    mobileActions.push({
      id: "resend",
      label: t("interviews.resendInvitation"),
      icon: Mail,
      onSelect: () => onRequestResend(interview),
    });
  }
  if (canCancel) {
    mobileActions.push({
      id: "cancel",
      label: t("interviews.cancelThisSchedule"),
      icon: Trash2,
      destructive: true,
      onSelect: () => onRequestCancel(interview),
    });
  }

  const hasActions = canCancel || canResend || canUpdate || canOpenScorecard;

  const criteriaItems = interview.scorecard
    ? [
        {
          key: "technical",
          label: t("interviews.technicalCriteria"),
          score: interview.scorecard.technicalScore,
        },
        {
          key: "communication",
          label: t("interviews.communicationCriteria"),
          score: interview.scorecard.communicationScore,
        },
        {
          key: "culture",
          label: t("interviews.cultureFitCriteria"),
          score: interview.scorecard.cultureScore,
        },
        {
          key: "problemSolving",
          label: t("interviews.problemSolvingCriteria"),
          score: interview.scorecard.problemSolvingScore,
        },
      ].filter((item): item is { key: string; label: string; score: number } =>
        Boolean(item.score),
      )
    : [];

  return (
    <div className="@container rounded-xl border border-border bg-muted/20 text-card-foreground overflow-hidden">
      {/* Compact Header Row: Round + Mobile Menu + Collapse */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <InterviewRoundBadge interview={interview} />
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {mobileActions.length > 0 && (
            <MobileOverflowMenu
              size="sm"
              variant="ghost"
              ariaLabel={
                roundLabel
                  ? `${t("common.actions")}: ${roundLabel}`
                  : t("common.actions")
              }
              actions={mobileActions}
            />
          )}

          <AppButton
            type="button"
            variant="ghost"
            size="icon-sm"
            icon={isCollapsed ? ChevronDown : ChevronUp}
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-expanded={!isCollapsed}
            aria-label={
              roundLabel
                ? `${isCollapsed ? t("common.expand") : t("common.collapse")}: ${roundLabel}`
                : isCollapsed
                  ? t("common.expand")
                  : t("common.collapse")
            }
            title={isCollapsed ? t("common.expand") : t("common.collapse")}
            className="text-muted-foreground hover:text-foreground shrink-0"
          />
        </div>
      </div>

      {!isCollapsed && (
        <div className="border-t border-border/60 divide-y divide-border/60 text-xs">
          {/* Schedule Metadata */}
          <div className="px-3.5 py-3 sm:px-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <InterviewDateTime
                scheduledAt={interview.scheduledAt}
                showRelativeBadge
              />
              <InterviewFormatBadge interview={interview} size="sm" />
            </div>

            <div className="flex items-center gap-1.5 text-muted-foreground min-w-0">
              <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {t("interviews.tableHeaders.interviewer")}:{" "}
                <strong className="font-semibold text-foreground">
                  {interview.interviewer}
                </strong>
              </span>
            </div>

            <InterviewLocationLine interview={interview} />
          </div>

          {/* Internal Notes */}
          {interview.notes && (
            <div className="px-3.5 py-3 sm:px-4 space-y-1">
              <span className="font-semibold text-muted-foreground block">
                {t("interviews.notesAttached")}
              </span>
              <p className="text-foreground/90 whitespace-pre-wrap break-words border-l-2 border-border pl-2.5">
                {interview.notes}
              </p>
            </div>
          )}

          {/* Scorecard Overview */}
          {interview.scorecard && (
            <div className="px-3.5 py-3 sm:px-4 bg-amber-50/40 dark:bg-amber-950/20 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                  <Star
                    className="h-4 w-4 fill-amber-500 text-amber-500"
                    aria-hidden="true"
                  />
                  <span>
                    {t("interviews.ratingResult", {
                      score: interview.scorecard.overallRating,
                    })}
                  </span>
                </span>
                <InterviewRecommendationBadge
                  recommendation={interview.scorecard.recommendation}
                />
              </div>

              {criteriaItems.length > 0 && (
                <div className="grid grid-cols-1 @xl:grid-cols-2 @4xl:grid-cols-4 gap-2 @xl:gap-x-6 @xl:gap-y-1.5 @4xl:gap-2.5 pt-2 border-t border-amber-200/50 dark:border-amber-800/40">
                  {criteriaItems.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 min-w-0 @4xl:flex-col @4xl:items-start @4xl:justify-between @4xl:gap-1 @4xl:rounded-lg @4xl:bg-background/60 @4xl:border @4xl:border-amber-200/50 dark:@4xl:border-amber-800/40 @4xl:px-3 @4xl:py-2"
                    >
                      <span className="text-xs text-muted-foreground min-w-0 break-words">
                        {item.label}
                      </span>
                      <span className="font-semibold text-foreground inline-flex items-center gap-1 shrink-0 whitespace-nowrap tabular-nums">
                        <Star
                          className="h-3 w-3 fill-amber-400 text-amber-400 shrink-0"
                          aria-hidden="true"
                        />
                        {item.score}/5
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {interview.scorecard.feedback && (
                <div className="space-y-1 pt-2 border-t border-amber-200/50 dark:border-amber-800/40">
                  <span className="text-xs font-semibold text-muted-foreground block">
                    {t("interviews.detailedFeedback")}:
                  </span>
                  <p className="text-foreground/90 border-l-2 border-amber-400/70 pl-2.5">
                    &ldquo;{interview.scorecard.feedback}&rdquo;
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Desktop Inline Action Bar (Mobile actions are grouped in header MobileOverflowMenu) */}
          {hasActions && (
            <div className="hidden sm:flex flex-wrap items-center justify-end gap-2 px-3.5 py-2.5 sm:px-4 bg-card/50">
              {canCancel && (
                <AppButton
                  type="button"
                  size="sm"
                  variant="ghost"
                  icon={Trash2}
                  onClick={() => onRequestCancel(interview)}
                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  {t("interviews.cancelThisSchedule")}
                </AppButton>
              )}
              {canResend && (
                <AppButton
                  type="button"
                  size="sm"
                  variant="outline"
                  icon={Mail}
                  onClick={() => onRequestResend(interview)}
                >
                  {t("interviews.resendInvitation")}
                </AppButton>
              )}
              {canUpdate && (
                <AppButton
                  type="button"
                  size="sm"
                  variant="outline"
                  icon={Pencil}
                  onClick={() => onRequestEdit(interview)}
                >
                  {editLabel}
                </AppButton>
              )}
              {canOpenScorecard && (
                <AppButton
                  type="button"
                  size="sm"
                  variant={interview.scorecard ? "outline" : "default"}
                  icon={Star}
                  onClick={() => onRequestScorecard(interview)}
                >
                  {scorecardLabel}
                </AppButton>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
