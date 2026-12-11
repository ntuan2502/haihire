"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { JobWizardEditor } from "@/components/jobs/job-wizard-editor";
import { LoadingSpinner } from "@/components/shared";
import { useAuth } from "@/context/auth-context";
import { usePermissionState } from "@/hooks/use-has-permission";

export default function CreateJobPage() {
  const router = useRouter();
  const { loading } = useAuth();
  const { allowed: canCreateJob, isLoading: permLoading } =
    usePermissionState("job:create");

  useEffect(() => {
    if (!loading && !permLoading && !canCreateJob) {
      router.replace("/jobs");
    }
  }, [loading, permLoading, canCreateJob, router]);

  if (loading || permLoading) {
    return <LoadingSpinner />;
  }

  if (!canCreateJob) {
    return null;
  }

  return (
    <div className="h-[calc(100dvh-4rem)] group-has-data-[collapsible=icon]/sidebar-wrapper:h-[calc(100dvh-3rem)] min-h-0 flex flex-col overflow-hidden">
      <JobWizardEditor mode="create" />
    </div>
  );
}
