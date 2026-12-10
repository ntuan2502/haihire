"use client";

import Link from "next/link";
import { Briefcase, Calendar, MessageSquare, Plus } from "lucide-react";
import { AppButton, CustomSelect, StageBadge } from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { getInterviewsFromApplication } from "@/lib/interviews";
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
  density?: "default" | "compact";
}

/**
 * Shared candidate applications list with stage filter, apply CTA,
 * and clickable links to each application's dedicated workflow page.
 */
export function CandidateApplicationsList({
  jobs,
  stageFilter,
  onStageFilterChange,
  applications,
  totalApplicationsCount,
  onApplyToJob,
  density = "default",
}: CandidateApplicationsListProps) {
  const { t } = useI18n();
  const canCreateApplication = useHasPermission("application:create");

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
            const jobTitle = job?.title || t("common.positionFallback");
            const jobTypeLabel = getJobTypeLabel(job?.type, t);
            const allInterviews = getInterviewsFromApplication(app);

            return (
              <Link
                key={app.id}
                href={`/applications/${app.id}`}
                aria-label={`${t("applications.viewApplication")}: ${jobTitle}`}
                title={t("applications.viewApplication")}
                className="group block py-3.5 px-2 -mx-2 rounded-lg hover:bg-muted/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-xs"
              >
                <div className="space-y-0.5 min-w-0 leading-snug">
                  <h4 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors break-words">
                    {jobTitle}
                  </h4>
                  {jobTypeLabel && (
                    <p className="text-xs text-muted-foreground font-normal">
                      {jobTypeLabel}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground tabular-nums pt-0.5">
                    <span>
                      {t("applications.applied")}{" "}
                      {formatDate(
                        app.createdAt,
                        isCompact ? "short" : undefined,
                      )}
                    </span>
                    {allInterviews.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar
                          className="h-3 w-3 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {t("interviews.roundsCount", {
                            count: allInterviews.length,
                          })}
                        </span>
                      </span>
                    )}
                  </div>
                </div>

                {app.applicationNotes && app.applicationNotes.length > 0 && (
                  <div className="mt-2.5 text-xs text-foreground/90 bg-muted/50 border border-border p-2.5 rounded-lg flex items-start gap-2">
                    <MessageSquare
                      className="h-3 w-3 text-muted-foreground shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="line-clamp-2">
                      {app.applicationNotes[0]?.content}
                    </span>
                  </div>
                )}

                <div className="mt-2.5 flex items-center">
                  <StageBadge stage={app.stage} />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
