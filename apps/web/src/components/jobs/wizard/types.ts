import {
  formatNumberWithSeparators,
  parseSalaryDescriptor,
  type SalaryInput,
  type SalaryPeriod,
} from "@haihire/shared";
import type {
  ApplicationFormFieldMode,
  Job,
  JobScoringCriterion,
  ScreeningQuestion,
  ScreeningQuestionType,
} from "@/types";

export type StepId = 1 | 2 | 3 | 4;

export type {
  ApplicationFormFieldMode,
  SalaryPeriod,
  ScreeningQuestion,
  ScreeningQuestionType,
};

export type ScoringCriterion = JobScoringCriterion;

export interface JobWizardEditorProps {
  mode: "create" | "edit";
  initialJob?: Job | null;
}

export function parseSalaryRange(input?: SalaryInput | string | null): {
  min: string;
  max: string;
  currency: string | null;
  per: SalaryPeriod | null;
  negotiable: boolean;
} {
  const descriptor = parseSalaryDescriptor(input);
  if (!descriptor) {
    return { min: "", max: "", currency: null, per: null, negotiable: false };
  }
  if (descriptor.kind === "negotiable") {
    return { min: "", max: "", currency: null, per: null, negotiable: true };
  }
  if (descriptor.kind === "range") {
    return {
      min:
        descriptor.min !== null
          ? formatNumberWithSeparators(Math.round(descriptor.min))
          : "",
      max:
        descriptor.max !== null
          ? formatNumberWithSeparators(Math.round(descriptor.max))
          : "",
      currency: descriptor.currency,
      per: descriptor.period,
      negotiable: false,
    };
  }
  return { min: "", max: "", currency: null, per: null, negotiable: false };
}
