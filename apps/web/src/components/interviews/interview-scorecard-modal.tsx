"use client";

import { useState, useEffect, useId, useRef, type FormEvent } from "react";
import { Textarea } from "@/components/ui/textarea";
import { FieldFooter, FormModal } from "@/components/shared";
import { InterviewSummaryBanner } from "@/components/interviews/shared";
import { Star, AlertCircle, Lock } from "lucide-react";
import {
  INTERVIEW_FEEDBACK_MAX_LENGTH,
  formatNumberWithSeparators,
} from "@haihire/shared";
import {
  ScorecardRecommendationPicker,
  type ScorecardRecommendation,
} from "./scorecard-recommendation-picker";
import { ScorecardEditHistorySection } from "./scorecard-edit-history-section";
import { useAuth } from "@/context/auth-context";
import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { useSubmitScorecardMutation } from "@/hooks/use-queries";
import { useHasPermission } from "@/hooks/use-has-permission";
import { formatDate, getCandidateDisplayName } from "@/lib/utils";
import {
  canEditInterviewScorecard,
  isScorecardLockedStage,
  type ScheduledInterviewInfo,
  type InterviewScorecard,
} from "@/lib/interviews";

export interface ScorecardApplicationInput {
  id?: string | null;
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
}

export interface InterviewScorecardModalProps {
  isOpen: boolean;
  onClose: () => void;
  application?: ScorecardApplicationInput | null;
  interview?: ScheduledInterviewInfo | null;
  job?: { title?: string | null } | null;
  onSaved?: () => void;
}

export function InterviewScorecardModal({
  isOpen,
  onClose,
  application,
  interview,
  job,
  onSaved,
}: InterviewScorecardModalProps) {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const feedbackId = useId();
  const submitScorecardMutation = useSubmitScorecardMutation();
  const canSubmitScorecard = useHasPermission("interview:scorecard_submit");

  const [overallRating, setOverallRating] = useState<number>(4);
  const [recommendation, setRecommendation] =
    useState<ScorecardRecommendation>("YES");
  const [technicalScore, setTechnicalScore] = useState<number>(4);
  const [communicationScore, setCommunicationScore] = useState<number>(4);
  const [cultureScore, setCultureScore] = useState<number>(4);
  const [problemSolvingScore, setProblemSolvingScore] = useState<number>(4);
  const [feedback, setFeedback] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const initializedSessionRef = useRef<string | null>(null);

  // Sync existing scorecard once per (isOpen, interview.id) session so background SSE refetches don't wipe unsaved input
  useEffect(() => {
    if (!isOpen || !interview) {
      initializedSessionRef.current = null;
      return;
    }
    const sessionKey = interview.id || "__active__";
    if (initializedSessionRef.current === sessionKey) {
      return;
    }
    initializedSessionRef.current = sessionKey;

    setErrorMsg(null);
    if (interview.scorecard) {
      setOverallRating(interview.scorecard.overallRating || 4);
      setRecommendation(interview.scorecard.recommendation || "YES");
      setTechnicalScore(interview.scorecard.technicalScore || 4);
      setCommunicationScore(interview.scorecard.communicationScore || 4);
      setCultureScore(interview.scorecard.cultureScore || 4);
      setProblemSolvingScore(interview.scorecard.problemSolvingScore || 4);
      setFeedback(interview.scorecard.feedback || "");
    } else {
      setOverallRating(4);
      setRecommendation("YES");
      setTechnicalScore(4);
      setCommunicationScore(4);
      setCultureScore(4);
      setProblemSolvingScore(4);
      setFeedback("");
    }
  }, [isOpen, interview]);

  if (!application || !interview) return null;

  const isSaving = submitScorecardMutation.isPending;
  const isStageLocked = isScorecardLockedStage(application.stage);
  const canEdit = canEditInterviewScorecard({
    userId: user?.id,
    interviewerId: interview.interviewerId,
    hasSubmitPermission: canSubmitScorecard,
    applicationStage: application.stage,
  });
  const isReadOnly = !canEdit;
  const isDisabled = isReadOnly || isSaving;
  const existingScorecard = interview.scorecard;
  const isDirty = !existingScorecard
    ? true
    : overallRating !== (existingScorecard.overallRating || 4) ||
      recommendation !== (existingScorecard.recommendation || "YES") ||
      technicalScore !== (existingScorecard.technicalScore || 4) ||
      communicationScore !== (existingScorecard.communicationScore || 4) ||
      cultureScore !== (existingScorecard.cultureScore || 4) ||
      problemSolvingScore !== (existingScorecard.problemSolvingScore || 4) ||
      feedback.trim() !== (existingScorecard.feedback || "").trim();
  const candidateName = getCandidateDisplayName(application, locOverrides);
  const readOnlyNoticeMessage = !canSubmitScorecard
    ? t("interviews.scorecardNoPermission")
    : isStageLocked
      ? t("interviews.scorecardStageLocked")
      : t("interviews.scorecardAssignedOnly");

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (isReadOnly || isSaving || !interview.id) return;
    if (feedback.trim().length > INTERVIEW_FEEDBACK_MAX_LENGTH) {
      setErrorMsg(
        t("validation.maxLength", {
          max: formatNumberWithSeparators(INTERVIEW_FEEDBACK_MAX_LENGTH, {
            locale,
          }),
        }),
      );
      return;
    }
    setErrorMsg(null);
    try {
      const scorecardData: InterviewScorecard = {
        overallRating,
        recommendation,
        technicalScore,
        communicationScore,
        cultureScore,
        problemSolvingScore,
        feedback: feedback.trim() || undefined,
        evaluatedBy: user?.name || t("interviews.interviewer"),
        evaluatedAt: new Date().toISOString(),
      };

      await submitScorecardMutation.mutateAsync({
        id: interview.id,
        scorecard: scorecardData,
      });

      toast.success(t("interviews.scorecardSaveSuccessToast"));
      onSaved?.();
      onClose();
    } catch (err: unknown) {
      console.error("Failed to save interview scorecard:", err);
      setErrorMsg(
        getApiErrorMessage(err, t, "interviews.errors.saveScorecardFailed"),
      );
    }
  };

  // Helper for interactive star rating
  const renderStarRating = (
    value: number,
    onChange: (val: number) => void,
    size: "md" | "lg" = "md",
  ) => {
    const starSize = size === "lg" ? "h-6 w-6" : "h-4 w-4";
    return (
      <div className="flex items-center gap-1 shrink-0">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            disabled={isDisabled}
            aria-label={`${star}/5`}
            onClick={() => onChange(star)}
            className={`p-1 rounded-md transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring ${
              !isDisabled
                ? "hover:bg-accent cursor-pointer"
                : "cursor-default opacity-80"
            }`}
          >
            <Star
              className={`${starSize} ${
                star <= value
                  ? "fill-amber-400 text-amber-400"
                  : "text-muted-foreground/30"
              }`}
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    );
  };

  const getScoreLabel = (score: number) => {
    switch (score) {
      case 5:
        return `${t("interviews.ratings.excellent")} (5/5)`;
      case 4:
        return `${t("interviews.ratings.good")} (4/5)`;
      case 3:
        return `${t("interviews.ratings.meetsExpectations")} (3/5)`;
      case 2:
        return `${t("interviews.ratings.belowExpectations")} (2/5)`;
      case 1:
        return `${t("interviews.ratings.poor")} (1/5)`;
      default:
        return `${score}/5`;
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSave}
      title={t("interviews.scorecardTitle")}
      size="xl"
      isSubmitting={isSaving}
      submitDisabled={isReadOnly || !interview.id || !isDirty}
      submitLabel={t("interviews.saveScorecard")}
      savingLabel={t("common.saving")}
      cancelLabel={t("common.close")}
      error={errorMsg}
      bodyClassName="p-0 sm:p-0 space-y-0 bg-background"
    >
      {/* Candidate & Interview Summary Strip */}
      <div className="px-4 py-3.5 sm:px-6 border-b border-border bg-card">
        <InterviewSummaryBanner
          interview={interview}
          candidateName={candidateName}
          candidateEmail={
            application.candidateEmail ?? application.candidate?.email
          }
          jobTitle={job?.title || t("interviews.defaultJob")}
        />
      </div>

      {/* Modal Body */}
      <div className="p-4 sm:px-6 sm:py-5 space-y-5">
        {isReadOnly && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
            {isStageLocked && canSubmitScorecard ? (
              <Lock
                className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
            )}
            <span>{readOnlyNoticeMessage}</span>
          </div>
        )}

        {existingScorecard &&
          (existingScorecard.evaluatedBy ||
            existingScorecard.submittedByName ||
            existingScorecard.updatedAt ||
            existingScorecard.evaluatedAt) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground px-1">
              {(existingScorecard.evaluatedBy ||
                existingScorecard.submittedByName) && (
                <span>
                  {t("interviews.scorecardEvaluatedBy", {
                    name:
                      existingScorecard.evaluatedBy ||
                      existingScorecard.submittedByName ||
                      "",
                  })}
                </span>
              )}
              {(existingScorecard.updatedAt ||
                existingScorecard.evaluatedAt) && (
                <span className="tabular-nums">
                  {t("interviews.scorecardUpdatedAt", {
                    time: formatDate(
                      existingScorecard.updatedAt ||
                        existingScorecard.evaluatedAt ||
                        "",
                      "standard",
                      locOverrides,
                    ),
                  })}
                </span>
              )}
            </div>
          )}

        {/* 1. Overall Rating Hero Card */}
        <div className="p-5 rounded-xl bg-card text-card-foreground border border-border shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <h4 className="text-sm font-bold text-foreground">
              {t("interviews.overallRatingTitle")}
            </h4>
            <p className="text-xs text-muted-foreground">
              {getScoreLabel(overallRating)}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {renderStarRating(overallRating, setOverallRating, "lg")}
            <span className="text-2xl font-semibold font-mono tabular-nums text-amber-500 dark:text-amber-400 min-w-8 text-center">
              {overallRating}
            </span>
          </div>
        </div>

        {/* 2. Recommendation Decision Buttons */}
        <ScorecardRecommendationPicker
          value={recommendation}
          disabled={isDisabled}
          onChange={setRecommendation}
        />

        {/* 3. Detailed Criteria Assessment */}
        <div className="space-y-3">
          <label className="text-xs font-bold text-foreground block">
            {t("interviews.criteriaTitle")}
          </label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              {
                key: "technical",
                title: t("interviews.technicalCriteria"),
                desc: t("interviews.technicalDesc"),
                score: technicalScore,
                onChange: setTechnicalScore,
              },
              {
                key: "communication",
                title: t("interviews.communicationCriteria"),
                desc: t("interviews.communicationDesc"),
                score: communicationScore,
                onChange: setCommunicationScore,
              },
              {
                key: "culture",
                title: t("interviews.cultureFitCriteria"),
                desc: t("interviews.cultureFitDesc"),
                score: cultureScore,
                onChange: setCultureScore,
              },
              {
                key: "problemSolving",
                title: t("interviews.problemSolvingCriteria"),
                desc: t("interviews.problemSolvingDesc"),
                score: problemSolvingScore,
                onChange: setProblemSolvingScore,
              },
            ].map((item) => (
              <div
                key={item.key}
                className="p-3.5 sm:p-4 rounded-xl bg-card text-card-foreground border border-border shadow-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground">
                    {item.title}
                  </p>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </div>
                {renderStarRating(item.score, item.onChange)}
              </div>
            ))}
          </div>
        </div>

        {/* 4. Detailed Feedback & Comments */}
        <div className="space-y-1.5">
          <label
            htmlFor={feedbackId}
            className="text-xs font-bold text-foreground block"
          >
            {t("interviews.detailedFeedback")}
          </label>
          <Textarea
            id={feedbackId}
            rows={4}
            maxLength={INTERVIEW_FEEDBACK_MAX_LENGTH}
            disabled={isDisabled}
            placeholder={t("interviews.feedbackPlaceholder")}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            className="rounded-lg resize-none disabled:opacity-70 disabled:cursor-not-allowed"
          />
          <FieldFooter
            count={feedback.length}
            max={INTERVIEW_FEEDBACK_MAX_LENGTH}
          />
        </div>

        {(existingScorecard?.editHistory?.length ?? 0) > 0 && (
          <ScorecardEditHistorySection
            history={existingScorecard?.editHistory ?? []}
          />
        )}
      </div>
    </FormModal>
  );
}
