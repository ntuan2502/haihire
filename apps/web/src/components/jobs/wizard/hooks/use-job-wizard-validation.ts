import { useCallback, useState } from "react";
import {
  JOB_OPENINGS_MAX,
  JOB_OPENINGS_MIN,
  JOB_SALARY_MAX_AMOUNT,
  extractPlainTextFromHtml,
  parseFormattedNumber,
} from "@haihire/shared";
import type { JobType, WorkplaceType, ExperienceLevel } from "@/types";
import type { Step1TouchedState } from "../wizard-step-details";

interface UseJobWizardValidationProps {
  jobTitle: string;
  location: string;
  description: string;
  employmentType: JobType | "";
  experienceLevel: ExperienceLevel | "";
  workplace: WorkplaceType | "";
  payNegotiable: boolean;
  minSalary: string;
  maxSalary: string;
  currency: string | null;
  salaryPer: string | null;
  applicationDeadline?: string;
  startDate?: string;
  openings?: string;
}

export function useJobWizardValidation({
  jobTitle,
  location,
  description,
  employmentType,
  experienceLevel,
  workplace,
  payNegotiable,
  minSalary,
  maxSalary,
  currency,
  salaryPer,
  applicationDeadline = "",
  startDate = "",
  openings = "1",
}: UseJobWizardValidationProps) {
  const [touched, setTouched] = useState<Step1TouchedState>({
    title: false,
    location: false,
    description: false,
    employmentType: false,
    experienceLevel: false,
    workplace: false,
    currency: false,
    salaryPer: false,
    openings: false,
  });

  const isTitleValid = jobTitle.trim().length > 0;
  const isLocationValid = location.trim().length > 0;
  const isDescriptionValid = extractPlainTextFromHtml(description).length > 0;
  const isEmploymentTypeValid = Boolean(employmentType);
  const isExperienceLevelValid = Boolean(experienceLevel);
  const isWorkplaceValid = Boolean(workplace);

  const trimmedOpenings = openings.trim();
  const isOpeningsValid =
    trimmedOpenings === "" ||
    (/^\d+$/.test(trimmedOpenings) &&
      Number(trimmedOpenings) >= JOB_OPENINGS_MIN &&
      Number(trimmedOpenings) <= JOB_OPENINGS_MAX);

  const isScheduleDatesValid =
    !applicationDeadline || !startDate || startDate >= applicationDeadline;

  const parsedMin = !payNegotiable ? parseFormattedNumber(minSalary) : null;
  const parsedMax = !payNegotiable ? parseFormattedNumber(maxSalary) : null;

  const hasSalaryData =
    !payNegotiable &&
    (minSalary.trim().length > 0 || maxSalary.trim().length > 0);
  const isCurrencyValid = !hasSalaryData || Boolean(currency);
  const isSalaryPerValid = !hasSalaryData || Boolean(salaryPer);
  const isSalaryLimitValid =
    payNegotiable ||
    ((parsedMin === null ||
      (parsedMin >= 0 && parsedMin <= JOB_SALARY_MAX_AMOUNT)) &&
      (parsedMax === null ||
        (parsedMax >= 0 && parsedMax <= JOB_SALARY_MAX_AMOUNT)));
  const isSalaryRangeValid =
    payNegotiable ||
    parsedMin === null ||
    parsedMax === null ||
    parsedMin <= parsedMax;

  const hasScheduleErrors = !isOpeningsValid || !isScheduleDatesValid;
  const hasCompensationErrors =
    !isCurrencyValid ||
    !isSalaryPerValid ||
    !isSalaryLimitValid ||
    !isSalaryRangeValid;

  const isStep1Valid =
    isTitleValid &&
    isLocationValid &&
    isDescriptionValid &&
    isEmploymentTypeValid &&
    isExperienceLevelValid &&
    isWorkplaceValid &&
    !hasScheduleErrors &&
    !hasCompensationErrors;

  const showTitleError = touched.title && !isTitleValid;
  const showLocationError = touched.location && !isLocationValid;
  const showDescriptionError = touched.description && !isDescriptionValid;
  const showEmploymentTypeError =
    touched.employmentType && !isEmploymentTypeValid;
  const showExperienceLevelError =
    touched.experienceLevel && !isExperienceLevelValid;
  const showWorkplaceError = touched.workplace && !isWorkplaceValid;
  const showCurrencyError =
    hasSalaryData && touched.currency && !isCurrencyValid;
  const showSalaryPerError =
    hasSalaryData && touched.salaryPer && !isSalaryPerValid;
  const showSalaryLimitError = !payNegotiable && !isSalaryLimitValid;
  const showSalaryRangeError = !payNegotiable && !isSalaryRangeValid;
  const showStartDateError = !isScheduleDatesValid;
  const showOpeningsError = touched.openings && !isOpeningsValid;

  const touchAllStep1 = useCallback(() => {
    setTouched({
      title: true,
      location: true,
      description: true,
      employmentType: true,
      experienceLevel: true,
      workplace: true,
      currency: true,
      salaryPer: true,
      openings: true,
    });
  }, []);

  const resetTouched = useCallback(() => {
    setTouched({
      title: false,
      location: false,
      description: false,
      employmentType: false,
      experienceLevel: false,
      workplace: false,
      currency: false,
      salaryPer: false,
      openings: false,
    });
  }, []);

  return {
    touched,
    setTouched,
    touchAllStep1,
    resetTouched,
    isTitleValid,
    isLocationValid,
    isDescriptionValid,
    isEmploymentTypeValid,
    isExperienceLevelValid,
    isWorkplaceValid,
    isOpeningsValid,
    isScheduleDatesValid,
    hasSalaryData,
    isCurrencyValid,
    isSalaryPerValid,
    isSalaryLimitValid,
    isSalaryRangeValid,
    hasScheduleErrors,
    hasCompensationErrors,
    isStep1Valid,
    showTitleError,
    showLocationError,
    showDescriptionError,
    showEmploymentTypeError,
    showExperienceLevelError,
    showWorkplaceError,
    showCurrencyError,
    showSalaryPerError,
    showSalaryLimitError,
    showSalaryRangeError,
    showStartDateError,
    showOpeningsError,
  };
}

export type JobWizardValidation = ReturnType<typeof useJobWizardValidation>;
