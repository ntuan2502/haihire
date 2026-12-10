import { CandidateApplicationsList } from "@/components/candidates/shared/candidate-applications-list";
import type { Application, Job } from "@/types";

interface CandidateApplicationsTabProps {
  jobs: Job[];
  stageFilter: string;
  setStageFilter: (val: string) => void;
  filteredCandidateApps: Application[];
  totalApplicationsCount?: number;
  onOpenApplyModal: () => void;
}

export function CandidateApplicationsTab({
  jobs,
  stageFilter,
  setStageFilter,
  filteredCandidateApps,
  totalApplicationsCount,
  onOpenApplyModal,
}: CandidateApplicationsTabProps) {
  return (
    <CandidateApplicationsList
      jobs={jobs}
      stageFilter={stageFilter}
      onStageFilterChange={setStageFilter}
      applications={filteredCandidateApps}
      totalApplicationsCount={totalApplicationsCount}
      onApplyToJob={onOpenApplyModal}
      density="default"
    />
  );
}
