"use client";

import {
  Briefcase,
  CalendarPlus,
  ExternalLink,
  MessageSquare,
  Plus,
} from "lucide-react";
import { AppButton } from "@/components/shared";
import { CustomSelect } from "@/components/shared/custom-select";
import { StageBadge } from "@/components/shared/stage-badge";
import { CandidateInterviewsList } from "@/components/interviews/candidate-interviews-list";
import { formatDate, type CandidateItem } from "@/lib/utils";
import { getStageLabel } from "@/lib/stages";
import {
  getInterviewsFromApplication,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import type { Application, Job } from "@/types";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";

export interface CandidateDrawerApplicationsTabProps {
  candidate: CandidateItem;
  jobs: Job[];
  canEdit: boolean;
  stageFilter: string;
  onStageFilterChange: (stage: string) => void;
  applications: Application[];
  totalApplicationsCount: number;
  onApplyToJob: (candidate: CandidateItem) => void;
  onScheduleInterview: (
    app: Application,
    interview?: ScheduledInterviewInfo | null,
  ) => void;
  onCancelInterview: (
    app: Application,
    interviewOrId?: ScheduledInterviewInfo | string,
  ) => void;
}

export function CandidateDrawerApplicationsTab({
  candidate,
  jobs,
  canEdit: _canEdit,
  stageFilter,
  onStageFilterChange,
  applications,
  totalApplicationsCount,
  onApplyToJob,
  onScheduleInterview,
  onCancelInterview,
}: CandidateDrawerApplicationsTabProps) {
  const { t } = useI18n();
  const canCreateApplication = useHasPermission("application:create");
  const canCreateInterview = useHasPermission("interview:create");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CustomSelect
          id="candidate-drawer-stage-filter"
          aria-label={t("candidates.allStages")}
          value={stageFilter}
          onChange={onStageFilterChange}
          options={[
            { value: "ALL", label: t("candidates.allStages") },
            { value: "APPLIED", label: t("pipeline.stages.applied") },
            { value: "SCREENING", label: t("pipeline.stages.screening") },
            { value: "INTERVIEW", label: t("pipeline.stages.interview") },
            { value: "OFFER", label: t("pipeline.stages.offer") },
            { value: "HIRED", label: t("pipeline.stages.hired") },
            { value: "REJECTED", label: t("pipeline.stages.rejected") },
          ]}
          size="sm"
          triggerClassName="h-7 w-28 text-[11px] font-normal"
        />

        {canCreateApplication && (
          <AppButton
            type="button"
            variant="outline"
            size="xs"
            icon={Plus}
            onClick={() => onApplyToJob(candidate)}
            className="text-[11px] shadow-xs whitespace-nowrap"
          >
            {t("candidates.applyToJob")}
          </AppButton>
        )}
      </div>

      {applications.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-center space-y-1.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-1">
            <Briefcase className="h-4 w-4" />
          </div>
          <h4 className="text-xs font-semibold text-foreground">
            {totalApplicationsCount === 0
              ? t("candidates.noApplicationsYet")
              : t("candidates.noApplicationsMatchingStage")}
          </h4>
          <p className="text-[11px] text-muted-foreground">
            {totalApplicationsCount === 0
              ? t("candidates.applyCandidateHint")
              : t("candidates.trySelectingDifferentStage")}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {applications.map((app: Application) => {
            const job = jobs.find((j) => j.id === app.jobId);
            const allInterviews = getInterviewsFromApplication(app);
            return (
              <div key={app.id} className="py-4 space-y-3 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <h4 className="font-semibold text-foreground truncate">
                      {job?.title || t("common.positionFallback")}
                    </h4>
                    <p className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      {t("common.status")}: {getStageLabel(app.stage, t)} •{" "}
                      {t("applications.appliedBadge")}{" "}
                      {formatDate(app.createdAt, "short")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <StageBadge stage={app.stage} />
                    <AppButton
                      href={`/applications/${app.id}`}
                      variant="outline"
                      size="icon-xs"
                      icon={ExternalLink}
                      className="size-7 text-muted-foreground hover:text-foreground shadow-2xs"
                      aria-label={t("applications.viewApplication")}
                      title={t("applications.viewApplication")}
                    />
                    {canCreateInterview && allInterviews.length === 0 && (
                      <AppButton
                        type="button"
                        size="xs"
                        icon={CalendarPlus}
                        onClick={() => onScheduleInterview(app)}
                        className="font-medium shadow-xs"
                      >
                        {t("interviews.scheduleInterview")}
                      </AppButton>
                    )}
                  </div>
                </div>

                <CandidateInterviewsList
                  application={app}
                  onSchedule={(intv) => onScheduleInterview(app, intv)}
                  onCancelInterview={(intv) => onCancelInterview(app, intv)}
                  canEdit={canCreateInterview}
                  showSectionHeader={false}
                  hideIfEmpty={allInterviews.length === 0}
                />

                {app.applicationNotes && app.applicationNotes.length > 0 && (
                  <div className="text-[11px] text-foreground/90 bg-muted/50 border border-border p-2.5 rounded-lg flex items-start gap-2">
                    <MessageSquare className="h-3 w-3 text-muted-foreground shrink-0 mt-0.5" />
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
