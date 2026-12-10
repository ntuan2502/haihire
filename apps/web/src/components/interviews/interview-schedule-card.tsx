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

  return (
    <div className="rounded-xl border border-border bg-background/40 text-card-foreground p-4 space-y-3">
      {/* Compact Header Row: Round + Mobile Menu + Collapse */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <InterviewRoundBadge interview={interview} />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {mobileActions.length > 0 && (
            <MobileOverflowMenu
              size="sm"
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
        <>
          {/* Key Schedule Info */}
          <div className="rounded-lg bg-muted/40 border border-border p-3 space-y-2 text-xs">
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

            <InterviewLocationLine
              interview={interview}
              className="pt-2 border-t border-border/60"
            />
          </div>

          {interview.notes && (
            <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs space-y-1">
              <span className="font-bold text-foreground">
                {t("interviews.notesAttached")}
              </span>
              <p className="text-foreground/90 whitespace-pre-wrap break-words">
                {interview.notes}
              </p>
            </div>
          )}

          {/* Scorecard Overview */}
          {interview.scorecard && (
            <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/80 space-y-2.5 text-xs">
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

              {(interview.scorecard.technicalScore ||
                interview.scorecard.communicationScore ||
                interview.scorecard.cultureScore ||
                interview.scorecard.problemSolvingScore) && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-amber-200/60 dark:border-amber-800/60">
                  {interview.scorecard.technicalScore && (
                    <div className="p-2 rounded-lg bg-card/80 border border-amber-200/50 dark:border-amber-900/40">
                      <span className="text-xs text-muted-foreground block">
                        {t("interviews.technicalCriteria")}
                      </span>
                      <span className="font-bold text-foreground flex items-center gap-1 mt-0.5">
                        <Star
                          className="h-3 w-3 fill-amber-400 text-amber-400"
                          aria-hidden="true"
                        />
                        {interview.scorecard.technicalScore}/5
                      </span>
                    </div>
                  )}
                  {interview.scorecard.communicationScore && (
                    <div className="p-2 rounded-lg bg-card/80 border border-amber-200/50 dark:border-amber-900/40">
                      <span className="text-xs text-muted-foreground block">
                        {t("interviews.communicationCriteria")}
                      </span>
                      <span className="font-bold text-foreground flex items-center gap-1 mt-0.5">
                        <Star
                          className="h-3 w-3 fill-amber-400 text-amber-400"
                          aria-hidden="true"
                        />
                        {interview.scorecard.communicationScore}/5
                      </span>
                    </div>
                  )}
                  {interview.scorecard.cultureScore && (
                    <div className="p-2 rounded-lg bg-card/80 border border-amber-200/50 dark:border-amber-900/40">
                      <span className="text-xs text-muted-foreground block">
                        {t("interviews.cultureFitCriteria")}
                      </span>
                      <span className="font-bold text-foreground flex items-center gap-1 mt-0.5">
                        <Star
                          className="h-3 w-3 fill-amber-400 text-amber-400"
                          aria-hidden="true"
                        />
                        {interview.scorecard.cultureScore}/5
                      </span>
                    </div>
                  )}
                  {interview.scorecard.problemSolvingScore && (
                    <div className="p-2 rounded-lg bg-card/80 border border-amber-200/50 dark:border-amber-900/40">
                      <span className="text-xs text-muted-foreground block">
                        {t("interviews.problemSolvingCriteria")}
                      </span>
                      <span className="font-bold text-foreground flex items-center gap-1 mt-0.5">
                        <Star
                          className="h-3 w-3 fill-amber-400 text-amber-400"
                          aria-hidden="true"
                        />
                        {interview.scorecard.problemSolvingScore}/5
                      </span>
                    </div>
                  )}
                </div>
              )}

              {interview.scorecard.feedback && (
                <div className="pt-2 border-t border-amber-200/60 dark:border-amber-800/60">
                  <span className="text-xs font-semibold text-muted-foreground block mb-0.5">
                    {t("interviews.detailedFeedback")}:
                  </span>
                  <p className="text-foreground/90 bg-card/60 p-2.5 rounded-lg border border-amber-100 dark:border-amber-900/30">
                    &ldquo;{interview.scorecard.feedback}&rdquo;
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Desktop Inline Action Bar (Mobile actions are grouped in header MobileOverflowMenu) */}
          {hasActions && (
            <div className="hidden sm:flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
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
        </>
      )}
    </div>
  );
}
