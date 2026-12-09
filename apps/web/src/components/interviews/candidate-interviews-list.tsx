"use client";

import { useMemo, useState } from "react";
import {
  Calendar,
  CalendarPlus,
  Mail,
  Pencil,
  Star,
  Trash2,
  User,
} from "lucide-react";
import { isStageEligibleForInterview } from "@haihire/shared";
import { AppButton } from "@/components/shared";
import { ApplicationSectionCard } from "@/components/applications/detail/application-section-card";
import {
  InterviewDateTime,
  InterviewFormatBadge,
  InterviewLocationLine,
  InterviewRecommendationBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import { getCandidateDisplayName, normalizeEmailAddress } from "@/lib/utils";
import { CancelInterviewModal } from "./cancel-interview-modal";
import { InterviewScorecardModal } from "./interview-scorecard-modal";
import { ResendInterviewInvitationModal } from "./resend-interview-invitation-modal";
import {
  getInterviewsFromApplication,
  isInterviewUpcoming,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";
import { useHasPermission } from "@/hooks/use-has-permission";
import type { Interview } from "@/types";

export interface CandidateInterviewsListProps {
  application?: {
    id?: string;
    stage?: string | null;
    candidateName?: string | null;
    candidateEmail?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    candidate?: {
      name?: string | null;
      email?: string | null;
      firstName?: string | null;
      lastName?: string | null;
    } | null;
    job?: {
      title?: string | null;
    } | null;
    interviews?: Interview[] | null;
    notes?: string | null;
  } | null;
  interviews?: Interview[] | null;
  notes?: string | null;
  candidateName?: string;
  candidateEmail?: string | null;
  onSchedule?: (interview?: ScheduledInterviewInfo) => void;
  onCancelInterview?: (interview?: ScheduledInterviewInfo) => void;
  canEdit?: boolean;
  title?: string;
  showSectionHeader?: boolean;
  className?: string;
  hideIfEmpty?: boolean;
}

export function CandidateInterviewsList({
  application,
  interviews,
  notes,
  candidateName,
  candidateEmail,
  onSchedule,
  onCancelInterview,
  canEdit = true,
  title,
  showSectionHeader = true,
  className = "",
  hideIfEmpty = false,
}: CandidateInterviewsListProps) {
  const { t } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const hasCreateInterview = useHasPermission("interview:create");
  const hasUpdateInterview = useHasPermission("interview:update");
  const hasDeleteInterview = useHasPermission("interview:delete");
  const canSubmitScorecard = useHasPermission("interview:scorecard_submit");
  const canScheduleNew =
    canEdit &&
    hasCreateInterview &&
    isStageEligibleForInterview(application?.stage);
  const canUpdateSchedule = canEdit && hasUpdateInterview;
  const canCancelSchedule = canEdit && hasDeleteInterview;
  const resolvedCandidateEmail = normalizeEmailAddress(
    candidateEmail ??
      application?.candidateEmail ??
      application?.candidate?.email,
  );
  const resolvedCandidateName =
    candidateName?.trim() ||
    (application ? getCandidateDisplayName(application, locOverrides) : "");
  const [nowMs] = useState(() => Date.now());
  const [interviewToCancel, setInterviewToCancel] =
    useState<ScheduledInterviewInfo | null>(null);
  const [interviewToResend, setInterviewToResend] =
    useState<ScheduledInterviewInfo | null>(null);
  const [interviewToScore, setInterviewToScore] =
    useState<ScheduledInterviewInfo | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  const handleConfirmCancel = async () => {
    if (!interviewToCancel) return;
    try {
      setIsCancelling(true);
      await onCancelInterview?.(interviewToCancel);
      setInterviewToCancel(null);
    } finally {
      setIsCancelling(false);
    }
  };

  const allInterviews = useMemo(() => {
    if (interviews && Array.isArray(interviews) && interviews.length > 0) {
      return getInterviewsFromApplication({ interviews, notes });
    }
    if (application) {
      return getInterviewsFromApplication(application);
    }
    return [];
  }, [application, interviews, notes]);

  const scheduleButton =
    canScheduleNew && onSchedule ? (
      <AppButton
        type="button"
        variant="default"
        icon={CalendarPlus}
        responsiveIconOnly={showSectionHeader}
        onClick={() => onSchedule?.()}
        className="shrink-0"
      >
        {t("applications.scheduleInterview")}
      </AppButton>
    ) : null;

  if (allInterviews.length === 0) {
    if (hideIfEmpty) {
      return null;
    }

    if (!showSectionHeader) {
      return (
        <div className={`space-y-4 ${className}`}>
          <div className="rounded-xl border border-border bg-background/40 p-6 text-center space-y-2">
            <Calendar className="h-7 w-7 text-muted-foreground mx-auto" />
            <h4 className="text-xs font-semibold text-foreground">
              {t("applications.noInterviews")}
            </h4>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              {t("applications.noInterviewsDesc")}
            </p>
          </div>
        </div>
      );
    }

    return (
      <ApplicationSectionCard
        icon={Calendar}
        title={title || t("applications.sections.interviews")}
        statusMeta={
          <span className="text-xs text-muted-foreground">
            {t("applications.noInterviews")}
          </span>
        }
        headerActions={scheduleButton}
        collapsible
        bodyDivider
        testId="candidate-interviews-section"
        className={className}
      >
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          {t("applications.noInterviewsDesc")}
        </p>
      </ApplicationSectionCard>
    );
  }

  const interviewCards = (
    <div className="space-y-3">
      {allInterviews.map((scheduled, idx) => {
        const upcoming = isInterviewUpcoming(scheduled.scheduledAt, nowMs);
        const canOpenScorecard =
          Boolean(scheduled.id) &&
          (Boolean(scheduled.scorecard) || canSubmitScorecard);

        return (
          <div
            key={scheduled.id || `${scheduled.scheduledAt}-${idx}`}
            className="rounded-xl border border-border bg-background/40 text-card-foreground p-4 space-y-3"
          >
            {/* Card Header: Combined Round + Type badge + Upcoming/Completed Status */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <InterviewRoundBadge interview={scheduled} />

              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold border shrink-0 ${
                  upcoming
                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60"
                    : "bg-secondary text-secondary-foreground border-border"
                }`}
              >
                {upcoming
                  ? t("interviews.kpiScheduled")
                  : t("interviews.completedScheduleBadge")}
              </span>
            </div>

            {/* Key Schedule Info */}
            <div className="rounded-lg bg-muted/40 border border-border p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <InterviewDateTime
                  scheduledAt={scheduled.scheduledAt}
                  showRelativeBadge
                />
                <InterviewFormatBadge interview={scheduled} size="sm" />
              </div>

              <div className="flex items-center gap-1.5 text-muted-foreground min-w-0">
                <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {t("interviews.tableHeaders.interviewer")}:{" "}
                  <strong className="font-semibold text-foreground">
                    {scheduled.interviewer}
                  </strong>
                </span>
              </div>

              <InterviewLocationLine
                interview={scheduled}
                className="pt-2 border-t border-border/60"
              />
            </div>

            {scheduled.notes && (
              <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs space-y-1">
                <span className="font-bold text-foreground">
                  {t("interviews.notesAttached")}
                </span>
                <p className="text-foreground/90 whitespace-pre-wrap break-words">
                  {scheduled.notes}
                </p>
              </div>
            )}

            {/* Scorecard Overview */}
            {scheduled.scorecard && (
              <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/80 space-y-2.5 text-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                    <Star
                      className="h-4 w-4 fill-amber-500 text-amber-500"
                      aria-hidden="true"
                    />
                    <span>
                      {t("interviews.ratingResult", {
                        score: scheduled.scorecard.overallRating,
                      })}
                    </span>
                  </span>
                  <InterviewRecommendationBadge
                    recommendation={scheduled.scorecard.recommendation}
                  />
                </div>

                {/* Criteria breakdown */}
                {(scheduled.scorecard.technicalScore ||
                  scheduled.scorecard.communicationScore ||
                  scheduled.scorecard.cultureScore ||
                  scheduled.scorecard.problemSolvingScore) && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-amber-200/60 dark:border-amber-800/60">
                    {scheduled.scorecard.technicalScore && (
                      <div className="p-2 rounded-lg bg-card/80 border border-amber-200/50 dark:border-amber-900/40">
                        <span className="text-xs text-muted-foreground block">
                          {t("interviews.technicalCriteria")}
                        </span>
                        <span className="font-bold text-foreground flex items-center gap-1 mt-0.5">
                          <Star
                            className="h-3 w-3 fill-amber-400 text-amber-400"
                            aria-hidden="true"
                          />
                          {scheduled.scorecard.technicalScore}/5
                        </span>
                      </div>
                    )}
                    {scheduled.scorecard.communicationScore && (
                      <div className="p-2 rounded-lg bg-card/80 border border-amber-200/50 dark:border-amber-900/40">
                        <span className="text-xs text-muted-foreground block">
                          {t("interviews.communicationCriteria")}
                        </span>
                        <span className="font-bold text-foreground flex items-center gap-1 mt-0.5">
                          <Star
                            className="h-3 w-3 fill-amber-400 text-amber-400"
                            aria-hidden="true"
                          />
                          {scheduled.scorecard.communicationScore}/5
                        </span>
                      </div>
                    )}
                    {scheduled.scorecard.cultureScore && (
                      <div className="p-2 rounded-lg bg-card/80 border border-amber-200/50 dark:border-amber-900/40">
                        <span className="text-xs text-muted-foreground block">
                          {t("interviews.cultureFitCriteria")}
                        </span>
                        <span className="font-bold text-foreground flex items-center gap-1 mt-0.5">
                          <Star
                            className="h-3 w-3 fill-amber-400 text-amber-400"
                            aria-hidden="true"
                          />
                          {scheduled.scorecard.cultureScore}/5
                        </span>
                      </div>
                    )}
                    {scheduled.scorecard.problemSolvingScore && (
                      <div className="p-2 rounded-lg bg-card/80 border border-amber-200/50 dark:border-amber-900/40">
                        <span className="text-xs text-muted-foreground block">
                          {t("interviews.problemSolvingCriteria")}
                        </span>
                        <span className="font-bold text-foreground flex items-center gap-1 mt-0.5">
                          <Star
                            className="h-3 w-3 fill-amber-400 text-amber-400"
                            aria-hidden="true"
                          />
                          {scheduled.scorecard.problemSolvingScore}/5
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {scheduled.scorecard.feedback && (
                  <div className="pt-2 border-t border-amber-200/60 dark:border-amber-800/60">
                    <span className="text-xs font-semibold text-muted-foreground block mb-0.5">
                      {t("interviews.detailedFeedback")}:
                    </span>
                    <p className="text-foreground/90 bg-card/60 p-2.5 rounded-lg border border-amber-100 dark:border-amber-900/30">
                      &ldquo;{scheduled.scorecard.feedback}&rdquo;
                    </p>
                  </div>
                )}
              </div>
            )}

            {(canCancelSchedule || canUpdateSchedule || canOpenScorecard) && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
                {idx === 0 && canCancelSchedule && onCancelInterview && (
                  <AppButton
                    type="button"
                    size="sm"
                    variant="ghost"
                    icon={Trash2}
                    responsiveIconOnly
                    onClick={() => setInterviewToCancel(scheduled)}
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                  >
                    {t("interviews.cancelThisSchedule")}
                  </AppButton>
                )}
                {canUpdateSchedule &&
                  scheduled.id &&
                  resolvedCandidateEmail &&
                  upcoming && (
                    <AppButton
                      type="button"
                      size="sm"
                      variant="outline"
                      icon={Mail}
                      responsiveIconOnly
                      onClick={() => setInterviewToResend(scheduled)}
                    >
                      {t("interviews.resendInvitation")}
                    </AppButton>
                  )}
                {canUpdateSchedule && onSchedule && (
                  <AppButton
                    type="button"
                    size="sm"
                    variant="outline"
                    icon={Pencil}
                    responsiveIconOnly
                    onClick={() => onSchedule(scheduled)}
                  >
                    {idx === 0
                      ? t("interviews.editScheduleBtn")
                      : t("interviews.updateBtn")}
                  </AppButton>
                )}
                {canOpenScorecard && (
                  <AppButton
                    type="button"
                    size="sm"
                    variant={scheduled.scorecard ? "outline" : "default"}
                    icon={Star}
                    responsiveIconOnly
                    onClick={() => setInterviewToScore(scheduled)}
                  >
                    {scheduled.scorecard
                      ? t("interviews.viewEvaluation")
                      : t("interviews.scorecardAction")}
                  </AppButton>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const sharedModals = (
    <>
      <CancelInterviewModal
        isOpen={!!interviewToCancel}
        onClose={() => setInterviewToCancel(null)}
        onConfirm={handleConfirmCancel}
        candidateName={resolvedCandidateName || undefined}
        interview={interviewToCancel}
        jobTitle={application?.job?.title || undefined}
        isCancelling={isCancelling}
      />
      {interviewToResend && (
        <ResendInterviewInvitationModal
          isOpen={true}
          onClose={() => setInterviewToResend(null)}
          interview={interviewToResend}
          candidateName={resolvedCandidateName}
          candidateEmail={resolvedCandidateEmail}
          jobTitle={application?.job?.title || undefined}
        />
      )}
      {interviewToScore && (
        <InterviewScorecardModal
          isOpen={true}
          onClose={() => setInterviewToScore(null)}
          application={
            application ?? {
              candidateName: resolvedCandidateName,
              candidateEmail: resolvedCandidateEmail,
            }
          }
          interview={interviewToScore}
          job={application?.job}
        />
      )}
    </>
  );

  if (!showSectionHeader) {
    return (
      <div className={`space-y-4 ${className}`}>
        {interviewCards}
        {sharedModals}
      </div>
    );
  }

  return (
    <ApplicationSectionCard
      icon={Calendar}
      title={title || t("applications.sections.interviews")}
      statusMeta={
        <span className="text-xs text-muted-foreground">
          {t("interviews.roundsCount", { count: allInterviews.length })}
        </span>
      }
      headerActions={scheduleButton}
      collapsible
      testId="candidate-interviews-section"
      className={className}
    >
      {interviewCards}
      {sharedModals}
    </ApplicationSectionCard>
  );
}
