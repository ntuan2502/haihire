import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { JOB_SALARY_MAX_AMOUNT } from "@haihire/shared";
import { useJobWizardValidation } from "./use-job-wizard-validation";

function renderValidation(
  overrides: Partial<Parameters<typeof useJobWizardValidation>[0]> = {},
) {
  return renderHook(() =>
    useJobWizardValidation({
      jobTitle: "Senior Engineer",
      location: "Ho Chi Minh City",
      description: "<p>Lead backend architecture</p>",
      employmentType: "FULL_TIME",
      experienceLevel: "SENIOR_LEVEL",
      workplace: "HYBRID",
      payNegotiable: false,
      minSalary: "",
      maxSalary: "",
      currency: "VND",
      salaryPer: "MONTH",
      applicationDeadline: "",
      startDate: "",
      openings: "1",
      ...overrides,
    }),
  );
}

describe("useJobWizardValidation", () => {
  it("rejects minSalary > maxSalary and exceeds JOB_SALARY_MAX_AMOUNT", () => {
    const { result: inverted } = renderValidation({
      minSalary: "50,000,000",
      maxSalary: "20,000,000",
    });
    expect(inverted.current.isSalaryRangeValid).toBe(false);
    expect(inverted.current.showSalaryRangeError).toBe(true);
    expect(inverted.current.hasCompensationErrors).toBe(true);
    expect(inverted.current.isStep1Valid).toBe(false);

    const { result: overflow } = renderValidation({
      minSalary: String(JOB_SALARY_MAX_AMOUNT + 1),
      maxSalary: "",
    });
    expect(overflow.current.isSalaryLimitValid).toBe(false);
    expect(overflow.current.showSalaryLimitError).toBe(true);
    expect(overflow.current.isStep1Valid).toBe(false);
  });

  it("treats salary 0 as valid salary data and ignores salaryPer alone when min/max are empty", () => {
    const { result: zeroSalary } = renderValidation({
      minSalary: "0",
      maxSalary: "10,000,000",
      currency: null,
      salaryPer: "MONTH",
    });
    expect(zeroSalary.current.hasSalaryData).toBe(true);
    expect(zeroSalary.current.isCurrencyValid).toBe(false);

    const { result: periodOnly } = renderValidation({
      minSalary: "",
      maxSalary: "",
      currency: null,
      salaryPer: "MONTH",
    });
    expect(periodOnly.current.hasSalaryData).toBe(false);
    expect(periodOnly.current.isStep1Valid).toBe(true);
  });

  it("rejects startDate earlier than applicationDeadline", () => {
    const { result } = renderValidation({
      applicationDeadline: "2026-12-31",
      startDate: "2026-12-01",
    });
    expect(result.current.isScheduleDatesValid).toBe(false);
    expect(result.current.showStartDateError).toBe(true);
    expect(result.current.hasScheduleErrors).toBe(true);
    expect(result.current.isStep1Valid).toBe(false);
  });

  it("resets touched errors via resetTouched()", () => {
    const { result } = renderValidation({ jobTitle: "" });
    act(() => result.current.touchAllStep1());
    expect(result.current.showTitleError).toBe(true);

    act(() => result.current.resetTouched());
    expect(result.current.showTitleError).toBe(false);
  });
});
