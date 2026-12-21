import { SOURCING_TIME_RANGES, type TimeRangeFilter } from "@haihire/shared";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import type { Application, Interview, Job } from "@/types";
import type { DashboardInterviewItem } from "./dashboard-upcoming-interviews";

export function isValidTimeRange(
  value: string | null,
): value is TimeRangeFilter {
  return (
    typeof value === "string" &&
    (SOURCING_TIME_RANGES as readonly string[]).includes(value)
  );
}

export function mapInterviewsToDashboardItems(
  interviews: Interview[],
  jobsById: Map<string, Job>,
  sortOrder: "asc" | "desc",
): DashboardInterviewItem[] {
  const results: DashboardInterviewItem[] = interviews.map((intv) => {
    const app: Application = intv.application ?? {
      id: intv.applicationId,
      candidateId: "",
      jobId: intv.jobId || "",
      candidateName: intv.candidateName || "",
      candidateEmail: intv.candidateEmail || "",
      resumeUrl: "",
      resumeFileName: "",
      stage: "INTERVIEW",
      orderIndex: 0,
      createdAt: intv.createdAt,
      updatedAt: intv.updatedAt,
    };
    const resolvedJobId = app.jobId || intv.jobId || "";
    const job = resolvedJobId ? jobsById.get(resolvedJobId) : undefined;

    const scheduledInfo: ScheduledInterviewInfo = {
      id: intv.id,
      applicationId: intv.applicationId,
      scheduledAt: intv.scheduledAt,
      type: intv.type,
      format: intv.format,
      linkOrLocation: intv.linkOrLocation,
      locationMapUrl: intv.locationMapUrl ?? undefined,
      interviewer: intv.interviewer,
      interviewerId: intv.interviewerId ?? undefined,
      notes: intv.notes ?? undefined,
      round: intv.round,
      scorecard: intv.scorecard ?? undefined,
    };

    return {
      application: app,
      interview: scheduledInfo,
      job,
      jobTitle: intv.jobTitle,
    };
  });

  results.sort((a, b) => {
    const msA = a.interview.scheduledAt
      ? new Date(a.interview.scheduledAt).getTime()
      : 0;
    const msB = b.interview.scheduledAt
      ? new Date(b.interview.scheduledAt).getTime()
      : 0;
    return sortOrder === "asc" ? msA - msB : msB - msA;
  });

  return results;
}
