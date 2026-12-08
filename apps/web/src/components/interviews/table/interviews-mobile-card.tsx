"use client";

import { useState, type ReactNode } from "react";
import {
  Briefcase,
  CalendarPlus,
  ChevronDown,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Pencil,
  Star,
  Trash2,
  User,
  Video,
} from "lucide-react";
import { isStageEligibleForInterview } from "@haihire/shared";
import { AppButton } from "@/components/shared";
import { useLocalization } from "@/components/providers";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import {
  getInterviewTypeLabel,
  getRecommendationLabel,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import {
  formatDate,
  formatTime,
  getCandidateDisplayName,
  normalizeEmailAddress,
} from "@/lib/utils";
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
  canResend?: boolean;
  getRelativeDateBadge: (isoString?: string) => ReactNode;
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
  canResend = Boolean(onResendInvitation),
  getRelativeDateBadge,
}: InterviewsMobileCardProps) {
  const { t } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const locOverrides = isConfigured ? localization : undefined;
  const canSubmitScorecard = useHasPermission("interview:scorecard_submit");
  const [nowMs] = useState(() => Date.now());

  const displayName = getCandidateDisplayName(app, locOverrides);
  const candidateEmail = normalizeEmailAddress(
    app.candidateEmail ?? app.candidate?.email,
  );
  const isUpcoming = Boolean(
    currentInterview?.id && Date.parse(currentInterview.scheduledAt) > nowMs,
  );
  const canScheduleStage =
    allInterviews.length > 0 || isStageEligibleForInterview(app.stage);

  return (
    <div className="p-3.5 space-y-3 bg-card text-card-foreground">
      {/* Header: Candidate + Round Badges */}
      <div className="flex items-start justify-between gap-2.5">
        <button
          type="button"
          className="flex items-center min-w-0 text-left cursor-pointer"
          onClick={() => {
            if (job) onNavigateToPipeline(job.id, app.id, app.stage);
          }}
        >
          <div className="min-w-0">
            <p className="font-bold text-sm text-foreground truncate">
              {displayName}
            </p>
            {candidateEmail && (
              <p className="text-[11px] text-muted-foreground truncate">
                {candidateEmail}
              </p>
            )}
          </div>
        </button>

        <div className="flex flex-col items-end gap-1 shrink-0">
          {currentInterview ? (
            (() => {
              const roundTypeLabel = getInterviewTypeLabel(
                currentInterview.type,
                t,
              );
              const roundNumberLabel = currentInterview.round
                ? t("interviews.roundBadge", {
                    round: currentInterview.round,
                  })
                : null;
              const combinedRoundLabel =
                roundNumberLabel && roundTypeLabel
                  ? `${roundNumberLabel} - ${roundTypeLabel}`
                  : roundNumberLabel || roundTypeLabel;

              return combinedRoundLabel ? (
                <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-bold border border-primary/20 whitespace-nowrap">
                  {combinedRoundLabel}
                </span>
              ) : null;
            })()
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-bold border border-amber-200/80 dark:border-amber-900/60 whitespace-nowrap">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              <span>{t("interviews.awaitingScheduleBadge")}</span>
            </span>
          )}
        </div>
      </div>

      {/* Job + Schedule Info */}
      <div className="rounded-lg bg-muted/40 border border-border p-2.5 space-y-1.5 text-xs">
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
            <div className="flex flex-wrap items-center gap-1.5 font-bold text-foreground">
              <Clock
                className="h-3.5 w-3.5 text-primary shrink-0"
                aria-hidden="true"
              />
              <span>
                {formatDate(
                  currentInterview.scheduledAt,
                  "numeric",
                  locOverrides,
                )}{" "}
                • {formatTime(currentInterview.scheduledAt, locOverrides)}
              </span>
              {getRelativeDateBadge(currentInterview.scheduledAt)}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {currentInterview.format === "OFFICE" ? (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50">
                  <MapPin className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>{t("interviews.atOffice")}</span>
                </span>
              ) : (
                (() => {
                  const onlineLabel = currentInterview.format
                    ? t("interviews.onlineFormat", {
                        format: currentInterview.format,
                      })
                    : t("interviews.onlineMeeting");

                  return currentInterview.linkOrLocation?.startsWith("http") ? (
                    <a
                      href={currentInterview.linkOrLocation}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t("interviews.joinOnlineMeeting")}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 hover:underline transition-colors"
                    >
                      <Video className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>{onlineLabel}</span>
                      <ExternalLink
                        className="h-2.5 w-2.5"
                        aria-hidden="true"
                      />
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50">
                      <Video className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>{onlineLabel}</span>
                    </span>
                  );
                })()
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground pt-1 border-t border-border/60">
              <span className="inline-flex items-center gap-1 min-w-0 truncate">
                <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{currentInterview.interviewer}</span>
              </span>
              {currentInterview.scorecard ? (
                <button
                  type="button"
                  onClick={() => onOpenScorecard(app, currentInterview)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-bold border border-amber-200/80 shrink-0 cursor-pointer"
                >
                  <Star
                    className="h-3 w-3 fill-amber-400 text-amber-400"
                    aria-hidden="true"
                  />
                  <span>
                    {currentInterview.scorecard.overallRating} •{" "}
                    {getRecommendationLabel(
                      currentInterview.scorecard.recommendation,
                      t,
                    )}
                  </span>
                </button>
              ) : canSubmitScorecard ? (
                <button
                  type="button"
                  onClick={() => onOpenScorecard(app, currentInterview)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50/80 text-amber-700 text-[10px] font-bold border border-amber-200/70 shrink-0 cursor-pointer"
                >
                  <Star
                    className="h-2.5 w-2.5 text-amber-500"
                    aria-hidden="true"
                  />
                  <span>{t("interviews.rateNow")}</span>
                </button>
              ) : null}
            </div>
          </>
        )}
      </div>

      {/* Actions Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {previousInterviews.length > 0 ? (
          <button
            type="button"
            onClick={onToggleExpand}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-secondary text-secondary-foreground text-[11px] font-semibold cursor-pointer"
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
        ) : (
          <span />
        )}

        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
          {canResend &&
            currentInterview &&
            candidateEmail &&
            isUpcoming &&
            onResendInvitation && (
              <AppButton
                type="button"
                size="sm"
                variant="outline"
                icon={Mail}
                onClick={() => onResendInvitation(app, currentInterview)}
                className="h-8 px-2.5 text-xs"
              >
                {t("interviews.resendInvitation")}
              </AppButton>
            )}
          {canEdit && canScheduleStage && (
            <AppButton
              type="button"
              size="sm"
              variant="outline"
              icon={allInterviews.length > 0 ? Pencil : CalendarPlus}
              onClick={() =>
                onOpenScheduleModal(app, undefined, currentInterview)
              }
              className="h-8 px-2.5 text-xs"
            >
              {allInterviews.length > 0
                ? t("interviews.editSchedule")
                : t("interviews.scheduleNow")}
            </AppButton>
          )}
          {canEdit && currentInterview && onCancelInterview && (
            <AppButton
              type="button"
              size="icon-sm"
              variant="ghost"
              icon={Trash2}
              onClick={() => onCancelInterview(app, currentInterview)}
              aria-label={`${t("interviews.cancelThisSchedule")} - ${displayName}`}
              className="h-8 w-8 text-destructive hover:bg-destructive/10"
            />
          )}
        </div>
      </div>

      {isExpanded && previousInterviews.length > 0 && (
        <div className="pt-2 border-t border-border space-y-2">
          {previousInterviews.map((prev, idx) => (
            <div
              key={prev.id || `${prev.scheduledAt}-${idx}`}
              className="p-2.5 rounded-lg bg-muted/40 border border-border text-[11px] flex items-center justify-between gap-2"
            >
              <span className="font-semibold text-foreground">
                {prev.round
                  ? t("interviews.roundInterview", { round: prev.round })
                  : getInterviewTypeLabel(prev.type, t)}
              </span>
              <span className="text-muted-foreground tabular-nums">
                {formatDate(prev.scheduledAt, "numeric", locOverrides)} •{" "}
                {formatTime(prev.scheduledAt, locOverrides)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
