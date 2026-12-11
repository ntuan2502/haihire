import { useCallback, useEffect, useRef, useState } from "react";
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

export function getDraftStorageKey(
  organizationId?: string | null,
): string | null {
  return organizationId ? `${DRAFT_STORAGE_KEY}:${organizationId}` : null;
}

interface UseJobWizardDraftProps {
  mode: "create" | "edit";
  initialJob?: Job | null;
  organizationId?: string | null;
  currentStep: StepId;
  setCurrentStep: (step: StepId) => void;
  form: JobWizardFormState;
  onResetValidation?: () => void;
}

export function useJobWizardDraft({
  mode,
  initialJob,
  organizationId,
  currentStep,
  setCurrentStep,
  form,
  onResetValidation,
}: UseJobWizardDraftProps) {
  const storageKey = getDraftStorageKey(organizationId);
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [draftBannerDismissed, setDraftBannerDismissed] = useState(false);

  const restoredKeyRef = useRef<string | null>(null);
  const pendingRestoreHydrationRef = useRef(false);
  const lastSavedPayloadJsonRef = useRef<string | null>(null);
  const hasDraftInStorageRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const formRef = useRef(form);

  useEffect(() => {
    formRef.current = form;
  });

  const cancelPendingAutoSave = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
  }, []);

  useEffect(() => cancelPendingAutoSave, [cancelPendingAutoSave]);

  // Restore draft once per org storageKey when in create mode
  useEffect(() => {
    const activeForm = formRef.current;
    if (
      mode !== "create" ||
      initialJob ||
      !storageKey ||
      typeof window === "undefined"
    ) {
      return;
    }
    if (restoredKeyRef.current === storageKey) return;
    restoredKeyRef.current = storageKey;

    try {
      const savedRaw = localStorage.getItem(storageKey);
      if (!savedRaw) return;
      const draft = JSON.parse(savedRaw);
      if (draft && (draft.jobTitle || draft.description || draft.location)) {
        pendingRestoreHydrationRef.current = true;
        hasDraftInStorageRef.current = true;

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
          activeForm.setAutoScoreApplicants(Boolean(draft.autoScoreApplicants));

        const hasCompleteStep1 = Boolean(
          String(draft.jobTitle || "").trim() &&
          String(draft.location || "").trim() &&
          extractPlainTextFromHtml(String(draft.description || "")).length >
            0 &&
          draft.employmentType &&
          draft.experienceLevel &&
          draft.workplace,
        );
        if (
          hasCompleteStep1 &&
          (draft.currentStep === 1 ||
            draft.currentStep === 2 ||
            draft.currentStep === 3 ||
            draft.currentStep === 4)
        ) {
          setCurrentStep(draft.currentStep);
        } else {
          setCurrentStep(1);
        }

        setHasRestoredDraft(true);
        if (draft.savedAt) {
          setDraftSavedAt(formatTime(new Date(draft.savedAt)));
        }
      }
    } catch (err) {
      console.error("Failed to restore draft from localStorage:", err);
    }
  }, [mode, initialJob, storageKey, setCurrentStep]);

  // Debounced auto-save effect
  useEffect(() => {
    if (
      mode !== "create" ||
      initialJob ||
      !storageKey ||
      typeof window === "undefined"
    ) {
      return;
    }

    const draftPayload = {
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
    };

    const isEmptyDraft =
      !form.jobTitle.trim() &&
      !form.department.trim() &&
      !extractPlainTextFromHtml(form.description) &&
      !form.location.trim() &&
      !form.employmentType &&
      !form.experienceLevel &&
      !form.workplace;

    if (pendingRestoreHydrationRef.current) {
      if (isEmptyDraft) {
        return;
      }
      pendingRestoreHydrationRef.current = false;
      lastSavedPayloadJsonRef.current = JSON.stringify(draftPayload);
      return;
    }

    if (isEmptyDraft) {
      cancelPendingAutoSave();
      lastSavedPayloadJsonRef.current = null;
      if (hasDraftInStorageRef.current) {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // ignore
        }
        hasDraftInStorageRef.current = false;
        setDraftSavedAt(null);
      }
      return;
    }

    const payloadJson = JSON.stringify(draftPayload);
    if (payloadJson === lastSavedPayloadJsonRef.current) {
      return;
    }

    cancelPendingAutoSave();
    autoSaveTimerRef.current = setTimeout(() => {
      autoSaveTimerRef.current = null;
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ ...draftPayload, savedAt: Date.now() }),
        );
        lastSavedPayloadJsonRef.current = payloadJson;
        hasDraftInStorageRef.current = true;
        setDraftSavedAt(formatTime(new Date()));
      } catch (e) {
        console.error("Failed to auto-save draft:", e);
      }
    }, 800);

    return cancelPendingAutoSave;
  }, [
    mode,
    initialJob,
    storageKey,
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
    cancelPendingAutoSave,
  ]);

  const clearStorageDraft = useCallback(() => {
    cancelPendingAutoSave();
    pendingRestoreHydrationRef.current = false;
    lastSavedPayloadJsonRef.current = null;
    hasDraftInStorageRef.current = false;
    if (storageKey && typeof window !== "undefined") {
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
    }
  }, [cancelPendingAutoSave, storageKey]);

  const handleDiscardDraft = useCallback(() => {
    clearStorageDraft();
    form.resetForm();
    onResetValidation?.();
    setCurrentStep(1);
    setHasRestoredDraft(false);
    setDraftSavedAt(null);
  }, [clearStorageDraft, form, onResetValidation, setCurrentStep]);

  return {
    hasRestoredDraft,
    draftSavedAt,
    draftBannerDismissed,
    setDraftBannerDismissed,
    handleDiscardDraft,
    clearStorageDraft,
  };
}
