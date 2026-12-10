"use client";

import { CandidateApplicationsList } from "@/components/candidates/shared/candidate-applications-list";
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
  hideApplyButton?: boolean;
}

export function CandidateDrawerApplicationsTab({
  candidate,
  jobs,
  stageFilter,
  onStageFilterChange,
  applications,
  totalApplicationsCount,
  onApplyToJob,
  hideApplyButton,
}: CandidateDrawerApplicationsTabProps) {
  return (
    <CandidateApplicationsList
      jobs={jobs}
      stageFilter={stageFilter}
      onStageFilterChange={onStageFilterChange}
      applications={applications}
      totalApplicationsCount={totalApplicationsCount}
      onApplyToJob={() => onApplyToJob(candidate)}
      hideApplyButton={hideApplyButton}
      density="compact"
    />
  );
}
