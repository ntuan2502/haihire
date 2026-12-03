"use client";

import { CandidateApplicationsList } from "@/components/candidates/shared/candidate-applications-list";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import type { CandidateItem } from "@/lib/utils";
import type { Application, Job } from "@/types";

export interface CandidateDrawerApplicationsTabProps {
  candidate: CandidateItem;
  jobs: Job[];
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
  stageFilter,
  onStageFilterChange,
  applications,
  totalApplicationsCount,
  onApplyToJob,
  onScheduleInterview,
  onCancelInterview,
}: CandidateDrawerApplicationsTabProps) {
  return (
    <CandidateApplicationsList
      jobs={jobs}
      stageFilter={stageFilter}
      onStageFilterChange={onStageFilterChange}
      applications={applications}
      totalApplicationsCount={totalApplicationsCount}
      onApplyToJob={() => onApplyToJob(candidate)}
      onScheduleInterview={(app, intv) => onScheduleInterview(app, intv)}
      onCancelInterview={onCancelInterview}
      density="compact"
      showViewApplicationLink
    />
  );
}
