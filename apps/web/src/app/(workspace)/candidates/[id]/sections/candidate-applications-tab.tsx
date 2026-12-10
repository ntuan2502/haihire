import { CandidateApplicationsList } from "@/components/candidates/shared/candidate-applications-list";
import type { Application, Job } from "@/types";

interface CandidateApplicationsTabProps {
  jobs: Job[];
  stageFilter: string;
  setStageFilter: (val: string) => void;
  filteredCandidateApps: Application[];
  totalApplicationsCount?: number;
  onOpenApplyModal: () => void;
  hideApplyButton?: boolean;
}

export function CandidateApplicationsTab({
  jobs,
  stageFilter,
  setStageFilter,
  filteredCandidateApps,
  totalApplicationsCount,
  onOpenApplyModal,
  hideApplyButton,
}: CandidateApplicationsTabProps) {
  return (
    <CandidateApplicationsList
      jobs={jobs}
      stageFilter={stageFilter}
      onStageFilterChange={setStageFilter}
      applications={filteredCandidateApps}
      totalApplicationsCount={totalApplicationsCount}
      onApplyToJob={onOpenApplyModal}
      hideApplyButton={hideApplyButton}
      density="default"
    />
  );
}
