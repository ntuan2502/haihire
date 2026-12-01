import { useState, useEffect, useRef } from "react";
import {
  extractPlainTextFromHtml,
  formatNumericInputWithSeparators,
  normalizeSalaryPeriod,
} from "@haihire/shared";
import { formatTime } from "@/lib/utils";
import type { Job } from "@/types";
import type { StepId } from "../types";
import type { JobWizardFormState } from "./use-job-wizard-form-state";

export const DRAFT_STORAGE_KEY = "haihire_job_wizard_draft";

interface UseJobWizardDraftProps {
  mode: "create" | "edit";
  initialJob?: Job | null;
  currentStep: StepId;
  setCurrentStep: (step: StepId) => void;
  form: JobWizardFormState;
}

export function useJobWizardDraft({
  mode,
  initialJob,
  currentStep,
  setCurrentStep,
  form,
}: UseJobWizardDraftProps) {
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [draftBannerDismissed, setDraftBannerDismissed] = useState(false);
  const restorationAttempted = useRef(false);
  const formRef = useRef(form);

  useEffect(() => {
    formRef.current = form;
  });

  // Restore draft on mount if in create mode
  useEffect(() => {
    const activeForm = formRef.current;
    if (mode === "create" && !initialJob && typeof window !== "undefined") {
      if (restorationAttempted.current) return;
      restorationAttempted.current = true;
      try {
        const savedRaw = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (savedRaw) {
          const draft = JSON.parse(savedRaw);
          if (
            draft &&
            (draft.jobTitle || draft.description || draft.location)
          ) {
            if (draft.jobTitle !== undefined)
              activeForm.setJobTitle(draft.jobTitle);
            if (draft.department !== undefined)
              activeForm.setDepartment(draft.department);
            if (draft.location !== undefined)
              activeForm.setLocation(draft.location);
            if (draft.postalCode !== undefined)
              activeForm.setPostalCode(draft.postalCode);
            if (draft.employmentType !== undefined)
              activeForm.setEmploymentType(draft.employmentType);
            if (draft.experienceLevel !== undefined)
              activeForm.setExperienceLevel(draft.experienceLevel);
            if (draft.workplace !== undefined)
              activeForm.setWorkplace(draft.workplace);
            if (draft.scheduleOpen !== undefined)
              activeForm.setScheduleOpen(draft.scheduleOpen);
            if (draft.applicationDeadline !== undefined)
              activeForm.setApplicationDeadline(draft.applicationDeadline);
            if (draft.startDate !== undefined)
              activeForm.setStartDate(draft.startDate);
            if (draft.openings !== undefined)
              activeForm.setOpenings(draft.openings);
            if (draft.description !== undefined || draft.requirements) {
              const mergedDescription = [
                draft.description || "",
                draft.requirements || "",
              ]
                .filter(Boolean)
                .join("\n\n");
              activeForm.setDescription(mergedDescription);
            }
            if (draft.compensationOpen !== undefined)
              activeForm.setCompensationOpen(draft.compensationOpen);
            if (draft.payNegotiable !== undefined)
              activeForm.setPayNegotiable(draft.payNegotiable);
            if (draft.minSalary !== undefined)
              activeForm.setMinSalary(
                formatNumericInputWithSeparators(draft.minSalary),
              );
            if (draft.maxSalary !== undefined)
              activeForm.setMaxSalary(
                formatNumericInputWithSeparators(draft.maxSalary),
              );
            if (draft.currency !== undefined)
              activeForm.setCurrency(draft.currency);
            if (draft.salaryPer !== undefined)
              activeForm.setSalaryPer(normalizeSalaryPeriod(draft.salaryPer));
            if (draft.publishMode !== undefined)
              activeForm.setPublishMode(draft.publishMode);
            if (draft.phoneSetting !== undefined)
              activeForm.setPhoneSetting(draft.phoneSetting);
            if (draft.resumeSetting !== undefined)
              activeForm.setResumeSetting(draft.resumeSetting);
            if (draft.coverLetterSetting !== undefined)
              activeForm.setCoverLetterSetting(draft.coverLetterSetting);
            if (Array.isArray(draft.screeningQuestions))
              activeForm.setScreeningQuestions(draft.screeningQuestions);
            if (Array.isArray(draft.criteria))
              activeForm.setCriteria(draft.criteria);
            if (draft.autoScoreApplicants !== undefined)
              activeForm.setAutoScoreApplicants(
                Boolean(draft.autoScoreApplicants),
              );
            if (
              draft.currentStep !== undefined &&
              (draft.currentStep === 1 ||
                draft.currentStep === 2 ||
                draft.currentStep === 3 ||
                draft.currentStep === 4)
            ) {
              setCurrentStep(draft.currentStep);
            }
            setHasRestoredDraft(true);
            if (draft.savedAt) {
              setDraftSavedAt(formatTime(new Date(draft.savedAt)));
            }
          }
        }
      } catch (err) {
        console.error("Failed to restore draft from localStorage:", err);
      }
    }
  }, [mode, initialJob, setCurrentStep]);

  // Debounced auto-save effect
  useEffect(() => {
    if (mode !== "create" || initialJob || typeof window === "undefined")
      return;
    if (
      !form.jobTitle.trim() &&
      !extractPlainTextFromHtml(form.description) &&
      !form.location.trim()
    )
      return;

    const timer = setTimeout(() => {
      try {
        const draftData = {
          jobTitle: form.jobTitle,
          department: form.department,
          location: form.location,
          postalCode: form.postalCode,
          employmentType: form.employmentType,
          experienceLevel: form.experienceLevel,
          workplace: form.workplace,
          scheduleOpen: form.scheduleOpen,
          applicationDeadline: form.applicationDeadline,
          startDate: form.startDate,
          openings: form.openings,
          compensationOpen: form.compensationOpen,
          payNegotiable: form.payNegotiable,
          minSalary: form.minSalary,
          maxSalary: form.maxSalary,
          currency: form.currency,
          salaryPer: form.salaryPer,
          description: form.description,
          publishMode: form.publishMode,
          phoneSetting: form.phoneSetting,
          resumeSetting: form.resumeSetting,
          coverLetterSetting: form.coverLetterSetting,
          screeningQuestions: form.screeningQuestions,
          criteria: form.criteria,
          autoScoreApplicants: form.autoScoreApplicants,
          currentStep,
          savedAt: Date.now(),
        };
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draftData));
        setDraftSavedAt(formatTime(new Date()));
      } catch (e) {
        console.error("Failed to auto-save draft:", e);
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [
    mode,
    initialJob,
    form.jobTitle,
    form.department,
    form.location,
    form.postalCode,
    form.employmentType,
    form.experienceLevel,
    form.workplace,
    form.scheduleOpen,
    form.applicationDeadline,
    form.startDate,
    form.openings,
    form.compensationOpen,
    form.payNegotiable,
    form.minSalary,
    form.maxSalary,
    form.currency,
    form.salaryPer,
    form.description,
    form.publishMode,
    form.phoneSetting,
    form.resumeSetting,
    form.coverLetterSetting,
    form.screeningQuestions,
    form.criteria,
    form.autoScoreApplicants,
    currentStep,
  ]);

  const handleDiscardDraft = () => {
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    form.resetForm();
    setCurrentStep(1);
    setHasRestoredDraft(false);
    setDraftSavedAt(null);
  };

  const clearStorageDraft = () => {
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  };

  return {
    hasRestoredDraft,
    draftSavedAt,
    draftBannerDismissed,
    setDraftBannerDismissed,
    handleDiscardDraft,
    clearStorageDraft,
  };
}
