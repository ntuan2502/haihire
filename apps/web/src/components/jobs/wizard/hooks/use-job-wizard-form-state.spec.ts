import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  MAX_JOB_SCORING_CRITERIA,
  MAX_SCREENING_FILE_QUESTIONS,
  MAX_SCREENING_QUESTIONS,
  SCREENING_QUESTION_TEXT_MAX_LENGTH,
} from "@haihire/shared";
import { useJobWizardFormState } from "./use-job-wizard-form-state";

vi.mock("@/lib/utils", () => ({
  getActiveDefaultCurrency: () => "VND",
}));

describe("useJobWizardFormState caps", () => {
  it("caps screeningQuestions at MAX_SCREENING_QUESTIONS and file_upload at MAX_SCREENING_FILE_QUESTIONS", () => {
    const { result } = renderHook(() => useJobWizardFormState(null));

    act(() => {
      result.current.handleBulkAddScreeningQuestions(
        Array.from({ length: MAX_SCREENING_QUESTIONS + 5 }, (_, i) => ({
          text: `${"Q".repeat(SCREENING_QUESTION_TEXT_MAX_LENGTH + 20)}-${i}`,
          type: "file_upload",
          required: false,
        })),
      );
    });

    expect(result.current.screeningQuestions).toHaveLength(
      MAX_SCREENING_FILE_QUESTIONS,
    );
    expect(
      result.current.screeningQuestions.every(
        (q) => q.text.length <= SCREENING_QUESTION_TEXT_MAX_LENGTH,
      ),
    ).toBe(true);

    act(() => {
      result.current.handleBulkAddScreeningQuestions(
        Array.from({ length: MAX_SCREENING_QUESTIONS + 5 }, (_, i) => ({
          text: `Short ${i}`,
          type: "short_text",
          required: true,
        })),
      );
    });

    expect(result.current.screeningQuestions).toHaveLength(
      MAX_SCREENING_QUESTIONS,
    );
  });

  it("caps scoring criteria at MAX_JOB_SCORING_CRITERIA", () => {
    const { result } = renderHook(() => useJobWizardFormState(null));

    act(() => {
      result.current.handleReplaceCriteria(
        Array.from({ length: MAX_JOB_SCORING_CRITERIA + 3 }, (_, i) => ({
          id: `c-${i}`,
          title: `Criterion ${i}`,
          category: "Technical",
          description: "Desc",
          weight: 50,
          maxScore: 10,
          key: `crit_${i}`,
        })),
      );
    });

    expect(result.current.criteria).toHaveLength(MAX_JOB_SCORING_CRITERIA);

    act(() => {
      result.current.setNewCriterionTitle("Overflow criterion");
    });
    act(() => {
      result.current.handleAddCriterion();
    });

    expect(result.current.criteria).toHaveLength(MAX_JOB_SCORING_CRITERIA);
  });

  it("allows editing restored over-cap file_upload questions while blocking conversion to file_upload", () => {
    const legacyFileQuestions = Array.from(
      { length: MAX_SCREENING_FILE_QUESTIONS + 1 },
      (_, idx) => ({
        id: `q-file-${idx + 1}`,
        text: `Legacy Upload ${idx + 1}`,
        type: "file_upload" as const,
        required: false,
      }),
    );
    const { result } = renderHook(() =>
      useJobWizardFormState({
        id: "job-legacy",
        title: "Legacy Job",
        department: "Engineering",
        location: "Hanoi",
        type: "FULL_TIME",
        status: "PUBLISHED",
        description: "<p>Legacy description</p>",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        applicationFormConfig: {
          phone: "optional",
          resume: "required",
          coverLetter: "hidden",
          screeningQuestions: [
            ...legacyFileQuestions,
            {
              id: "q-text-1",
              text: "Portfolio link",
              type: "short_text",
              required: false,
            },
          ],
        },
      }),
    );

    act(() => {
      result.current.handleUpdateScreeningQuestion("q-file-1", {
        text: "Updated Legacy Upload 1",
        type: "file_upload",
        required: true,
      });
    });

    const editedFileQuestion = result.current.screeningQuestions.find(
      (q) => q.id === "q-file-1",
    );
    expect(editedFileQuestion?.text).toBe("Updated Legacy Upload 1");
    expect(editedFileQuestion?.required).toBe(true);

    act(() => {
      result.current.handleUpdateScreeningQuestion("q-text-1", {
        text: "Convert to upload",
        type: "file_upload",
        required: true,
      });
    });

    const unchangedTextQuestion = result.current.screeningQuestions.find(
      (q) => q.id === "q-text-1",
    );
    expect(unchangedTextQuestion?.type).toBe("short_text");
  });

  it("normalizes Vietnamese diacritics and deduplicates criterion keys", () => {
    const { result } = renderHook(() => useJobWizardFormState(null));

    act(() => {
      result.current.setNewCriterionTitle("Kỹ năng giao tiếp");
    });
    act(() => {
      result.current.handleAddCriterion("Desc");
    });
    act(() => {
      result.current.setNewCriterionTitle("Kỹ năng giao tiếp");
    });
    act(() => {
      result.current.handleAddCriterion("Desc");
    });

    expect(result.current.criteria).toHaveLength(2);
    expect(result.current.criteria[0].key).toBe("ky_nang_giao_tiep");
    expect(result.current.criteria[1].key).toBe("ky_nang_giao_tiep_2");
  });

  it("resets isDirty when synced from saved job response in edit mode", () => {
    const initialJob = {
      id: "job-1",
      title: "Frontend",
      department: "",
      location: "Hanoi",
      type: "FULL_TIME" as const,
      status: "PUBLISHED" as const,
      description: "<p>Initial</p>",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    const { result } = renderHook(() => useJobWizardFormState(initialJob));
    expect(result.current.isDirty).toBe(false);

    act(() => {
      result.current.setDepartment("Engineering");
    });
    expect(result.current.isDirty).toBe(true);

    act(() => {
      result.current.syncFromSavedJob({
        ...initialJob,
        department: "Engineering",
      });
    });
    expect(result.current.isDirty).toBe(false);
  });
});
