"use client";

import {
  Briefcase,
  CalendarPlus,
  ExternalLink,
  MessageSquare,
  Plus,
} from "lucide-react";
import { isStageEligibleForInterview } from "@haihire/shared";
import { CandidateInterviewsList } from "@/components/interviews/candidate-interviews-list";
import { AppButton, CustomSelect, StageBadge } from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import {
  getInterviewsFromApplication,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import { getJobTypeLabel } from "@/lib/jobs";
import { formatDate } from "@/lib/utils";
import type { Application, Job } from "@/types";

export interface CandidateApplicationsListProps {
  jobs: Job[];
  stageFilter: string;
  onStageFilterChange: (stage: string) => void;
  applications: Application[];
  totalApplicationsCount?: number;
  onApplyToJob: () => void;
  onScheduleInterview: (
    app: Application,
    interview: ScheduledInterviewInfo | null,
  ) => void;
  onCancelInterview: (
    app: Application,
    interviewOrId?: ScheduledInterviewInfo | string,
  ) => void;
  density?: "default" | "compact";
  showViewApplicationLink?: boolean;
}

/**
 * Shared candidate applications list with stage filter, apply CTA,
 * interview management, and consistent RBAC enforcement across page and drawer.
 */
export function CandidateApplicationsList({
  jobs,
  stageFilter,
  onStageFilterChange,
  applications,
  totalApplicationsCount,
  onApplyToJob,
  onScheduleInterview,
  onCancelInterview,
  density = "default",
  showViewApplicationLink = true,
}: CandidateApplicationsListProps) {
  const { t } = useI18n();
  const canCreateApplication = useHasPermission("application:create");
  const canCreateInterview = useHasPermission("interview:create");
  const canUpdateInterview = useHasPermission("interview:update");
  const canDeleteInterview = useHasPermission("interview:delete");
  const canManageInterviews =
    canCreateInterview || canUpdateInterview || canDeleteInterview;

  const isCompact = density === "compact";
  const allOptionLabel = isCompact
    ? t("candidates.allStages")
    : t("common.all");
  const totalCount = totalApplicationsCount ?? applications.length;
  const isFilteredEmpty =
    applications.length === 0 && totalCount > 0 && stageFilter !== "ALL";

  return (
    <div className={isCompact ? "space-y-3" : "space-y-4"}>
      <div
        className={`flex flex-wrap items-center justify-between ${
          isCompact ? "gap-2" : "gap-2.5"
        }`}
      >
        <CustomSelect
          id={
            isCompact
              ? "candidate-drawer-stage-filter"
              : "candidate-detail-stage-filter"
          }
          aria-label={allOptionLabel}
          value={stageFilter}
          onChange={onStageFilterChange}
          options={[
            { value: "ALL", label: allOptionLabel },
            { value: "APPLIED", label: t("pipeline.stages.applied") },
            { value: "SCREENING", label: t("pipeline.stages.screening") },
            { value: "INTERVIEW", label: t("pipeline.stages.interview") },
            { value: "OFFER", label: t("pipeline.stages.offer") },
            { value: "HIRED", label: t("pipeline.stages.hired") },
            { value: "REJECTED", label: t("pipeline.stages.rejected") },
          ]}
          size="sm"
          triggerClassName="w-40 sm:w-44"
        />

        {canCreateApplication && (
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            icon={Plus}
            responsiveIconOnly
            onClick={onApplyToJob}
            className="ml-auto shrink-0 whitespace-nowrap"
          >
            {t("candidates.applyToJob")}
          </AppButton>
        )}
      </div>

      {applications.length === 0 ? (
        isCompact ? (
          <div className="flex flex-col items-center justify-center py-8 text-center space-y-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-1">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
            </div>
            <h4 className="text-xs font-semibold text-foreground">
              {totalCount === 0
                ? t("candidates.noApplicationsYet")
                : t("candidates.noApplicationsMatchingStage")}
            </h4>
            <p className="text-xs text-muted-foreground">
              {totalCount === 0
                ? t("candidates.applyCandidateHint")
                : t("candidates.trySelectingDifferentStage")}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center space-y-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-1">
              <Briefcase className="h-5 w-5" aria-hidden="true" />
            </div>
            <h4 className="text-xs font-semibold text-foreground">
              {isFilteredEmpty
                ? t("candidates.noApplicationsMatchingStage")
                : t("candidates.noApplications")}
            </h4>
            {isFilteredEmpty && (
              <p className="text-xs text-muted-foreground">
                {t("candidates.trySelectingDifferentStage")}
              </p>
            )}
          </div>
        )
      ) : (
        <div className="divide-y divide-border">
          {applications.map((app) => {
            const job = jobs.find((j) => j.id === app.jobId);
            const jobTypeLabel = getJobTypeLabel(job?.type, t);
            const allInterviews = getInterviewsFromApplication(app);

            return (
              <div key={app.id} className="py-4 space-y-3 text-xs">
                <div
                  className={`flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 ${
                    isCompact ? "sm:gap-3" : "sm:gap-4"
                  }`}
                >
                  <div className="space-y-0.5 min-w-0 leading-snug">
                    <h4 className="text-sm font-semibold text-foreground break-words">
                      {job?.title || t("common.positionFallback")}
                    </h4>
                    {jobTypeLabel && (
                      <p className="text-xs text-muted-foreground font-normal">
                        {jobTypeLabel}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground tabular-nums pt-0.5">
                      {t("applications.applied")}{" "}
                      {formatDate(
                        app.createdAt,
                        isCompact ? "short" : undefined,
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 shrink-0 sm:ml-auto">
                    <StageBadge stage={app.stage} />
                    {showViewApplicationLink && (
                      <AppButton
                        href={`/applications/${app.id}`}
                        variant="outline"
                        size="icon-sm"
                        icon={ExternalLink}
                        className="text-muted-foreground hover:text-foreground"
                        aria-label={t("applications.viewApplication")}
                        title={t("applications.viewApplication")}
                      />
                    )}
                    {canCreateInterview &&
                      allInterviews.length === 0 &&
                      isStageEligibleForInterview(app.stage) && (
                        <AppButton
                          type="button"
                          size="sm"
                          icon={CalendarPlus}
                          onClick={() => onScheduleInterview(app, null)}
                        >
                          {t("interviews.scheduleInterview")}
                        </AppButton>
                      )}
                  </div>
                </div>

                <CandidateInterviewsList
                  application={app}
                  onSchedule={(intv) => onScheduleInterview(app, intv || null)}
                  onCancelInterview={(intv) => onCancelInterview(app, intv)}
                  canEdit={canManageInterviews}
                  showSectionHeader={false}
                  hideIfEmpty={allInterviews.length === 0}
                />

                {app.applicationNotes && app.applicationNotes.length > 0 && (
                  <div className="text-xs text-foreground/90 bg-muted/50 border border-border p-2.5 rounded-lg flex items-start gap-2">
                    <MessageSquare
                      className="h-3 w-3 text-muted-foreground shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="line-clamp-2">
                      {app.applicationNotes[0]?.content}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
