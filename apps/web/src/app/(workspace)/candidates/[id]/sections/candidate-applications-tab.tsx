import { CandidateApplicationsList } from "@/components/candidates/shared/candidate-applications-list";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import type { Application, Job } from "@/types";

interface CandidateApplicationsTabProps {
  jobs: Job[];
  stageFilter: string;
  setStageFilter: (val: string) => void;
  filteredCandidateApps: Application[];
  onOpenApplyModal: () => void;
  onScheduleInterview: (
    app: Application,
    intv: ScheduledInterviewInfo | null,
  ) => void;
  onCancelInterview: (
    app: Application,
    intvOrId?: ScheduledInterviewInfo | string,
  ) => void;
}

export function CandidateApplicationsTab({
  jobs,
  stageFilter,
  setStageFilter,
  filteredCandidateApps,
  onOpenApplyModal,
  onScheduleInterview,
  onCancelInterview,
}: CandidateApplicationsTabProps) {
  return (
    <CandidateApplicationsList
      jobs={jobs}
      stageFilter={stageFilter}
      onStageFilterChange={setStageFilter}
      applications={filteredCandidateApps}
      onApplyToJob={onOpenApplyModal}
      onScheduleInterview={onScheduleInterview}
      onCancelInterview={onCancelInterview}
      density="default"
    />
  );
}
