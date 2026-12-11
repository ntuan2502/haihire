"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { useJob } from "@/hooks/use-queries";
import { usePermissionState } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { LoadingSpinner, StatusState } from "@/components/shared";
import { JobWizardEditor } from "@/components/jobs/job-wizard-editor";

function JobSettingsPageContent() {
  const params = useParams();
  const rawJobId = params?.id;
  const jobId = Array.isArray(rawJobId) ? rawJobId[0] : (rawJobId as string);

  const { t } = useI18n();
  const { allowed: canUpdateJob, isLoading: permLoading } =
    usePermissionState("job:update");
  const { data: job, isLoading } = useJob(jobId, {
    enabled: !permLoading && canUpdateJob,
  });

  if (permLoading || isLoading) {
    return <LoadingSpinner />;
  }

  if (!canUpdateJob) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <StatusState
          status="403"
          variant="card"
          actionLabel={t("jobs.wizard.backToPipeline")}
          actionHref={`/jobs/${jobId}/pipeline`}
          className="w-full max-w-lg"
        />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <StatusState
          status="404"
          variant="card"
          actionLabel={t("jobs.allJobs")}
          actionHref="/jobs"
          className="w-full max-w-lg"
        />
      </div>
    );
  }

  return <JobWizardEditor mode="edit" initialJob={job} />;
}

export default function JobSettingsPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <JobSettingsPageContent />
    </Suspense>
  );
}
