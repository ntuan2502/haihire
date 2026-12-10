"use client";

import { useMemo, useState } from "react";
import { Calendar, CalendarPlus } from "lucide-react";
import { isStageEligibleForInterview } from "@haihire/shared";
import { AppButton } from "@/components/shared";
import { ApplicationSectionCard } from "@/components/applications/detail/application-section-card";
import { getCandidateDisplayName, normalizeEmailAddress } from "@/lib/utils";
import { CancelInterviewModal } from "./cancel-interview-modal";
import { InterviewScheduleCard } from "./interview-schedule-card";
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
        const canCancelThis =
          idx === 0 && canCancelSchedule && Boolean(onCancelInterview);
        const canResendThis =
          canUpdateSchedule &&
          Boolean(scheduled.id) &&
          Boolean(resolvedCandidateEmail) &&
          upcoming;
        const canUpdateThis = canUpdateSchedule && Boolean(onSchedule);

        return (
          <InterviewScheduleCard
            key={scheduled.id || `${scheduled.scheduledAt}-${idx}`}
            interview={scheduled}
            index={idx}
            canCancel={canCancelThis}
            canResend={canResendThis}
            canUpdate={canUpdateThis}
            canOpenScorecard={canOpenScorecard}
            onRequestCancel={(target) => setInterviewToCancel(target)}
            onRequestResend={(target) => setInterviewToResend(target)}
            onRequestEdit={(target) => onSchedule?.(target)}
            onRequestScorecard={(target) => setInterviewToScore(target)}
          />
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
