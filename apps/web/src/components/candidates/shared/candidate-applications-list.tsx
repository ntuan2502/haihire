"use client";

import Link from "next/link";
import { Briefcase, Calendar, MessageSquare, Plus } from "lucide-react";
import {
  AppButton,
  CustomSelect,
  EmptySectionState,
  StageBadge,
} from "@/components/shared";
import {
  useHasAnyPermission,
  useHasPermission,
} from "@/hooks/use-has-permission";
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
  hideApplyButton?: boolean;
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
  hideApplyButton = false,
  density = "default",
}: CandidateApplicationsListProps) {
  const { t } = useI18n();
  const canCreateApplication = useHasPermission("application:create");
  const canViewApplicationDetail = useHasAnyPermission([
    "application:view",
    "application:view_assigned",
  ]);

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

        {!hideApplyButton && canCreateApplication && (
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
        <EmptySectionState
          icon={Briefcase}
          title={
            isFilteredEmpty
              ? t("candidates.noApplicationsMatchingStage")
              : t("candidates.noApplications")
          }
          description={
            isFilteredEmpty
              ? t("candidates.trySelectingDifferentStage")
              : undefined
          }
        />
      ) : (
        <div className="divide-y divide-border">
          {applications.map((app) => {
            const job = jobs.find((j) => j.id === app.jobId);
            const jobTitle = job?.title || t("common.positionFallback");
            const jobTypeLabel = getJobTypeLabel(job?.type, t);
            const allInterviews = getInterviewsFromApplication(app);

            const itemContent = (
              <>
                <div className="space-y-0.5 min-w-0 leading-snug">
                  <h4
                    className={`text-sm font-semibold text-foreground transition-colors break-words ${
                      canViewApplicationDetail ? "group-hover:text-primary" : ""
                    }`}
                  >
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
              </>
            );

            return canViewApplicationDetail ? (
              <Link
                key={app.id}
                href={`/applications/${app.id}`}
                aria-label={`${t("applications.viewApplication")}: ${jobTitle}`}
                title={t("applications.viewApplication")}
                className="group block py-3.5 px-2 -mx-2 rounded-lg hover:bg-muted/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-xs"
              >
                {itemContent}
              </Link>
            ) : (
              <div key={app.id} className="block py-3.5 px-2 -mx-2 text-xs">
                {itemContent}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
