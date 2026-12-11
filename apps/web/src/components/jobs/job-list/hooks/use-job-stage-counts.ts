import { useCallback, useMemo } from "react";
import type { Job, ApplicationStage } from "@/types";
import type { JobStageCounts } from "../types";

export function useJobStageCounts(jobs: Job[]) {
  const jobsById = useMemo(
    () => new Map(jobs.map((job) => [job.id, job])),
    [jobs],
  );

  const getJobStageCounts = useCallback(
    (jobId: string): JobStageCounts => {
      const job = jobsById.get(jobId);
      const byStage = (job?.applicationsByStage || {}) as Record<
        string,
        number
      >;
      return {
        screening: byStage.SCREENING || 0,
        interview: byStage.INTERVIEW || 0,
        offer: byStage.OFFER || 0,
        hired: byStage.HIRED || 0,
        rejected: byStage.REJECTED || 0,
        byStage: byStage as Record<ApplicationStage, number>,
        total: job?.applicationsCount || 0,
      };
    },
    [jobsById],
  );

  return { getJobStageCounts };
}
