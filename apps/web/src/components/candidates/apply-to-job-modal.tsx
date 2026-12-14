"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { Building2, Check, Loader2 } from "lucide-react";
import { useCreateApplicationMutation, useOpenJobs } from "@/hooks/use-queries";
import { useAuth } from "@/context/auth-context";
import { useHasPermission } from "@/hooks/use-has-permission";
import { AppButton, DetailModal } from "@/components/shared";
import { useI18n } from "@/i18n";
import { getApiErrorMessage, type AppErrorSource } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { getJobTypeLabel } from "@/lib/jobs";
import type { Job, Application } from "@/types";

interface ApplyToJobModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidate: {
    id: string;
    name: string;
    email?: string | null;
    phone?: string;
    notes?: string;
    resumeUrl?: string | null;
    resumeFileName?: string | null;
    rawApp?: Application;
  } | null;
  existingApplications: Application[];
}

export function ApplyToJobModal({
  isOpen,
  onClose,
  candidate,
  existingApplications,
}: ApplyToJobModalProps) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [submittingJobId, setSubmittingJobId] = useState<string | null>(null);
  const [successJobId, setSuccessJobId] = useState<string | null>(null);
  const [errorSource, setErrorSource] = useState<AppErrorSource | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorMessage = errorSource ? getApiErrorMessage(errorSource, t) : null;
  const createApplicationMutation = useCreateApplicationMutation();

  useEffect(() => {
    if (!isOpen) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setErrorSource(null);
      setSuccessJobId(null);
      setSubmittingJobId(null);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const canViewJobs = useHasPermission("job:view");

  // Query only open/active jobs (status=PUBLISHED) from the backend API
  const { data: openJobs = [], isLoading: jobsLoading } = useOpenJobs(
    isOpen && canViewJobs ? user?.organizationId : null,
    { enabled: isOpen && canViewJobs },
  );

  // Set of job IDs candidate already applied to
  const candidateEmailLower = candidate?.email?.trim().toLowerCase() || "";
  const appliedJobIds = useMemo(
    () =>
      new Set(
        existingApplications
          .filter(
            (a) =>
              (candidate && a.candidateId === candidate.id) ||
              (candidateEmailLower &&
                a.candidateEmail &&
                a.candidateEmail.trim().toLowerCase() === candidateEmailLower),
          )
          .map((a) => a.jobId),
      ),
    [existingApplications, candidate, candidateEmailLower],
  );

  if (!candidate) return null;

  const isActionLocked = submittingJobId !== null || successJobId !== null;

  const handleClose = () => {
    if (submittingJobId !== null) return;
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setErrorSource(null);
    setSuccessJobId(null);
    onClose();
  };

  const handleApply = async (job: Job) => {
    if (isActionLocked) return;
    try {
      setErrorSource(null);
      setSubmittingJobId(job.id);
      const formData = new FormData();
      formData.append("jobId", String(job.id));
      formData.append("candidateId", candidate.id);
      if (candidate.email) {
        formData.append("candidateEmail", candidate.email);
      }
      if (candidate.phone) {
        formData.append("candidatePhone", candidate.phone);
      }

      const effectiveResumeUrl =
        candidate.resumeUrl || candidate.rawApp?.resumeUrl;
      const effectiveResumeFileName =
        candidate.resumeFileName || candidate.rawApp?.resumeFileName;

      if (effectiveResumeUrl) {
        formData.append("resumeUrl", effectiveResumeUrl);
        if (effectiveResumeFileName) {
          formData.append("resumeFileName", effectiveResumeFileName);
        }
      }

      await createApplicationMutation.mutateAsync(formData);
      toast.success(t("candidates.applySuccessToast"));
      setSuccessJobId(job.id);
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = setTimeout(() => {
        setSuccessJobId(null);
        setErrorSource(null);
        onClose();
      }, 600);
    } catch (err: unknown) {
      console.error("Failed to apply candidate to job:", err);
      setErrorSource(err);
    } finally {
      setSubmittingJobId(null);
    }
  };

  return (
    <DetailModal
      isOpen={isOpen}
      onClose={handleClose}
      title={t("applications.applyToJobTitle")}
      size="md"
      disableClose={submittingJobId !== null}
      footer={
        <AppButton
          type="button"
          variant="outline"
          disabled={submittingJobId !== null}
          onClick={handleClose}
        >
          {t("common.close")}
        </AppButton>
      }
      bodyClassName="p-4 sm:p-5 bg-background text-foreground space-y-3"
    >
      {errorMessage && (
        <div
          role="alert"
          className="p-2.5 rounded-lg bg-destructive/10 text-destructive text-xs font-medium border border-destructive/30"
        >
          {errorMessage}
        </div>
      )}

      {/* Job List */}
      <div className="space-y-2.5">
        {jobsLoading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2
              className="h-6 w-6 animate-spin text-muted-foreground"
              aria-hidden="true"
            />
          </div>
        ) : openJobs.length === 0 ? (
          <div className="text-center py-8 text-xs text-muted-foreground">
            {t("applications.noActiveJobs")}
          </div>
        ) : (
          openJobs.map((job) => {
            const isApplied = appliedJobIds.has(job.id);
            const isSubmittingThis = submittingJobId === job.id;
            const isSuccess = successJobId === job.id;

            const jobTypeLabel = getJobTypeLabel(job.type, t);
            const locationLabel =
              job.location || job.department || t("jobs.defaultLocation");

            return (
              <div
                key={job.id}
                className="p-3.5 sm:p-4 rounded-xl border border-border bg-card text-card-foreground hover:border-ring/50 flex items-center justify-between gap-3 transition-colors shadow-2xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-start gap-2">
                    <div className="h-6 w-6 rounded-md bg-muted text-foreground flex items-center justify-center shrink-0 mt-0.5">
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 leading-snug">
                      <h4
                        title={job.title}
                        className="text-xs sm:text-sm font-semibold text-foreground truncate"
                      >
                        {job.title}
                      </h4>
                      {jobTypeLabel && (
                        <p className="text-xs text-muted-foreground truncate">
                          {jobTypeLabel}
                        </p>
                      )}
                      {locationLabel && (
                        <p className="text-xs text-muted-foreground truncate">
                          {locationLabel}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="shrink-0">
                  {isSuccess ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 px-2.5 py-1">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("applications.appliedBadge")}
                    </span>
                  ) : isApplied ? (
                    <span className="text-xs font-medium text-muted-foreground px-2.5 py-1">
                      {t("applications.appliedBadge")}
                    </span>
                  ) : (
                    <AppButton
                      type="button"
                      variant="outline"
                      size="sm"
                      pending={isSubmittingThis}
                      disabled={isActionLocked}
                      onClick={() => handleApply(job)}
                      className="font-semibold shadow-2xs"
                    >
                      {t("applications.applyButton")}
                    </AppButton>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </DetailModal>
  );
}
