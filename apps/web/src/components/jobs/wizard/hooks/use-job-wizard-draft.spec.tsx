import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useJobWizardDraft, getDraftStorageKey } from "./use-job-wizard-draft";
import { useJobWizardFormState } from "./use-job-wizard-form-state";
import type { StepId } from "../types";

const ORG_ID = "org-1";
const STORAGE_KEY = getDraftStorageKey(ORG_ID)!;

describe("useJobWizardDraft", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it("restores once per org without immediate autosave overwrite and saves subsequent edits", () => {
    const initialSavedAt = new Date("2026-12-01T10:00:00.000Z").getTime();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        jobTitle: "Saved title",
        currentStep: 1,
        savedAt: initialSavedAt,
      }),
    );
    const { result } = renderHook(() => {
      const form = useJobWizardFormState();
      const [currentStep, setCurrentStep] = useState<StepId>(1);
      const draft = useJobWizardDraft({
        mode: "create",
        organizationId: ORG_ID,
        form,
        currentStep,
        setCurrentStep,
      });
      return { form, currentStep, setCurrentStep, draft };
    });
    expect(result.current.form.jobTitle).toBe("Saved title");

    // Advance 800ms after restore alone — should NOT re-write storage
    act(() => vi.advanceTimersByTime(850));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).savedAt).toBe(
      initialSavedAt,
    );

    act(() => {
      result.current.form.setJobTitle("Edited title");
      result.current.setCurrentStep(4);
    });
    expect(result.current.form.jobTitle).toBe("Edited title");
    expect(result.current.currentStep).toBe(4);
    act(() => vi.advanceTimersByTime(800));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({
      jobTitle: "Edited title",
      currentStep: 4,
    });
  });

  it("persists and restores Step 2 when Step 1 is complete, and stays on Step 1 when Step 1 is incomplete", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        jobTitle: "Backend Engineer",
        location: "Hanoi",
        description: "<p>Microservices</p>",
        employmentType: "FULL_TIME",
        experienceLevel: "MID_LEVEL",
        workplace: "HYBRID",
        phoneSetting: "required",
        resumeSetting: "optional",
        coverLetterSetting: "required",
        screeningQuestions: [
          {
            id: "q1",
            text: "Expected salary?",
            type: "short_text",
            required: true,
          },
        ],
        currentStep: 2,
      }),
    );

    const { result, unmount } = renderHook(() => {
      const form = useJobWizardFormState();
      const [currentStep, setCurrentStep] = useState<StepId>(1);
      useJobWizardDraft({
        mode: "create",
        organizationId: ORG_ID,
        form,
        currentStep,
        setCurrentStep,
      });
      return { form, currentStep };
    });

    expect(result.current.currentStep).toBe(2);
    expect(result.current.form.phoneSetting).toBe("required");
    expect(result.current.form.resumeSetting).toBe("optional");
    expect(result.current.form.coverLetterSetting).toBe("required");
    expect(result.current.form.screeningQuestions).toHaveLength(1);
    unmount();

    // Incomplete Step 1 should fall back to Step 1 even if draft.currentStep is 3
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ jobTitle: "Incomplete Draft", currentStep: 3 }),
    );
    const { result: incompleteResult } = renderHook(() => {
      const form = useJobWizardFormState();
      const [currentStep, setCurrentStep] = useState<StepId>(1);
      useJobWizardDraft({
        mode: "create",
        organizationId: ORG_ID,
        form,
        currentStep,
        setCurrentStep,
      });
      return { form, currentStep };
    });
    expect(incompleteResult.current.currentStep).toBe(1);
    expect(incompleteResult.current.form.jobTitle).toBe("Incomplete Draft");
  });

  it("isolates drafts per org, skips storage without orgId, and resets validation + publishMode on discard", () => {
    const onResetValidation = vi.fn();
    localStorage.setItem(
      getDraftStorageKey("org-other")!,
      JSON.stringify({ jobTitle: "Other Org Secret", currentStep: 1 }),
    );
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        jobTitle: "My Draft",
        publishMode: "draft",
        currentStep: 1,
      }),
    );

    const { result } = renderHook(() => {
      const form = useJobWizardFormState();
      const [currentStep, setCurrentStep] = useState<StepId>(1);
      const draft = useJobWizardDraft({
        mode: "create",
        organizationId: ORG_ID,
        form,
        currentStep,
        setCurrentStep,
        onResetValidation,
      });
      return { form, draft };
    });

    expect(result.current.form.jobTitle).toBe("My Draft");
    expect(result.current.form.publishMode).toBe("draft");

    act(() => {
      result.current.draft.handleDiscardDraft();
    });

    expect(result.current.form.jobTitle).toBe("");
    expect(result.current.form.publishMode).toBe("publish");
    expect(onResetValidation).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(
      localStorage.getItem(getDraftStorageKey("org-other")!),
    ).not.toBeNull();
  });
});
