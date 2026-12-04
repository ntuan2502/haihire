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
});
