import { useRouter } from "next/navigation";
import {
  SOFT_DELETE_RECOVERY_DAYS,
  buildFormattedSalaryRange,
  normalizeSalaryPeriod,
  parseFormattedNumber,
} from "@haihire/shared";
import { useAuth } from "@/context/auth-context";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { toast } from "@/lib/toast";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  useCreateJobMutation,
  useUpdateJobMutation,
  useDeleteJobMutation,
} from "@/hooks/use-queries";
import type {
  Job,
  JobType,
  JobStatus,
  WorkplaceType,
  ExperienceLevel,
} from "@/types";
import type { StepId } from "../types";
import type { JobWizardFormState } from "./use-job-wizard-form-state";
import type { JobWizardValidation } from "./use-job-wizard-validation";

interface UseJobWizardSubmitProps {
  mode: "create" | "edit";
  initialJob?: Job | null;
  form: JobWizardFormState;
  validation: JobWizardValidation;
  clearStorageDraft: () => void;
  setCurrentStep: (step: StepId) => void;
}

export function useJobWizardSubmit({
  mode,
  initialJob,
  form,
  validation,
  clearStorageDraft,
  setCurrentStep,
}: UseJobWizardSubmitProps) {
  const { t } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const canViewJobs = useHasPermission("job:view");
  const createJobMutation = useCreateJobMutation();
  const updateJobMutation = useUpdateJobMutation();
  const deleteJobMutation = useDeleteJobMutation();

  const isSaving =
    mode === "create"
      ? createJobMutation.isPending
      : updateJobMutation.isPending;

  const formattedSalaryRange =
    buildFormattedSalaryRange({
      negotiable: form.payNegotiable,
      minSalary: form.minSalary,
      maxSalary: form.maxSalary,
      currency: form.currency,
      salaryPer: form.salaryPer,
    }) || undefined;

  const handleSaveJob = async () => {
    const salaryRange = buildFormattedSalaryRange({
      negotiable: form.payNegotiable,
      minSalary: form.minSalary,
      maxSalary: form.maxSalary,
      currency: form.currency,
      salaryPer: form.salaryPer,
    });
    const parsedMinRaw = form.payNegotiable
      ? null
      : parseFormattedNumber(form.minSalary);
    const parsedMaxRaw = form.payNegotiable
      ? null
      : parseFormattedNumber(form.maxSalary);
    const salaryMin = parsedMinRaw !== null ? Math.round(parsedMinRaw) : null;
    const salaryMax = parsedMaxRaw !== null ? Math.round(parsedMaxRaw) : null;
    const hasNumericSalary = salaryMin !== null || salaryMax !== null;
    const salaryCurrency =
      form.payNegotiable || !hasNumericSalary ? null : form.currency || null;
    const salaryPeriod =
      form.payNegotiable || !hasNumericSalary
        ? null
        : normalizeSalaryPeriod(form.salaryPer);
    const salaryNegotiable = form.payNegotiable;

    if (!validation.isStep1Valid) {
      validation.touchAllStep1();
      if (validation.hasScheduleErrors) {
        form.setScheduleOpen(true);
      }
      if (validation.hasCompensationErrors) {
        form.setCompensationOpen(true);
      }
      setCurrentStep(1);
      form.setFormError(t("jobs.fillRequiredFields"));
      return;
    }

    const typeMapped: JobType = (form.employmentType as JobType) || "FULL_TIME";

    const statusMapped: JobStatus =
      form.publishMode === "publish"
        ? "PUBLISHED"
        : form.publishMode === "closed"
          ? "CLOSED"
          : "DRAFT";

    const parsedOpenings = form.openings.trim()
      ? Number(form.openings.trim())
      : 1;

    try {
      form.setFormError(null);
      const applicationFormConfig = {
        phone: form.phoneSetting,
        resume: form.resumeSetting,
        coverLetter: form.coverLetterSetting,
        screeningQuestions: form.screeningQuestions,
      };
      const scoringConfig = {
        criteria: form.criteria,
        autoScore: form.autoScoreApplicants,
      };

      if (mode === "create") {
        await createJobMutation.mutateAsync({
          title: form.jobTitle.trim(),
          department: form.department.trim(),
          location: form.location.trim(),
          postalCode: form.postalCode.trim() || undefined,
          experienceLevel:
            (form.experienceLevel as ExperienceLevel) || undefined,
          workplace: (form.workplace as WorkplaceType) || undefined,
          type: typeMapped,
          applicationDeadline: form.applicationDeadline || undefined,
          startDate: form.startDate || undefined,
          openings: parsedOpenings,
          description: form.description,
          salaryRange: salaryRange || undefined,
          salaryMin: salaryMin ?? undefined,
          salaryMax: salaryMax ?? undefined,
          salaryCurrency: salaryCurrency ?? undefined,
          salaryPeriod: salaryPeriod ?? undefined,
          salaryNegotiable,
          status: statusMapped,
          applicationFormConfig,
          scoringConfig,
          organizationId: user?.organizationId ?? null,
        });

        clearStorageDraft();
        toast.success(t("jobs.wizard.createSuccess"));
        router.push(canViewJobs ? "/jobs" : "/dashboard");
      } else if (mode === "edit" && initialJob) {
        const updatedJob = await updateJobMutation.mutateAsync({
          id: initialJob.id,
          data: {
            title: form.jobTitle.trim(),
            department: form.department.trim(),
            location: form.location.trim(),
            postalCode: form.postalCode.trim() || null,
            experienceLevel: (form.experienceLevel as ExperienceLevel) || null,
            workplace: (form.workplace as WorkplaceType) || null,
            type: typeMapped,
            applicationDeadline: form.applicationDeadline || null,
            startDate: form.startDate || null,
            openings: parsedOpenings,
            description: form.description,
            salaryRange: salaryRange || null,
            salaryMin,
            salaryMax,
            salaryCurrency,
            salaryPeriod,
            salaryNegotiable,
            status: statusMapped,
            applicationFormConfig,
            scoringConfig,
          },
        });

        if (updatedJob) {
          form.syncFromSavedJob(updatedJob);
        }
        toast.success(t("jobs.wizard.saveSuccess"));
      }
    } catch (err) {
      console.error("Failed to save job opening:", err);
      form.setFormError(
        getApiErrorMessage(err, t, "jobs.wizard.errors.saveFailed"),
      );
    }
  };

  const handleDeleteJob = async () => {
    if (!initialJob) return;
    try {
      await deleteJobMutation.mutateAsync(initialJob.id);
      toast.success(
        t("jobs.deleteSuccessToast", { days: SOFT_DELETE_RECOVERY_DAYS }),
      );
      router.push("/jobs");
    } catch (err) {
      console.error("Failed to delete job:", err);
      const message = getApiErrorMessage(err, t);
      toast.error(message);
      form.setFormError(message);
    }
  };

  const handleCancel = () => {
    if (mode === "create") {
      router.push("/jobs");
    } else {
      router.push(`/jobs/${initialJob?.id}/pipeline`);
    }
  };

  return {
    isSaving,
    isDeleting: deleteJobMutation.isPending,
    formattedSalaryRange,
    handleSaveJob,
    handleDeleteJob,
    handleCancel,
  };
}
