import { formatNumericInputWithSeparators } from "@haihire/shared";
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
  ScreeningQuestion,
  ScreeningQuestionType,
};

export type ScoringCriterion = JobScoringCriterion;

export interface JobWizardEditorProps {
  mode: "create" | "edit";
  initialJob?: Job | null;
}

export function parseSalaryRange(salaryRange?: string | null) {
  if (!salaryRange) {
    return { min: "", max: "", currency: null, per: null, negotiable: false };
  }
  if (salaryRange.toLowerCase().includes("negotiable")) {
    return { min: "", max: "", currency: null, per: null, negotiable: true };
  }
  const mainPart = salaryRange.split("/")[0] ?? salaryRange;
  const parts = mainPart.split("-");
  const toFormattedInt = (segment: string) =>
    formatNumericInputWithSeparators(segment.replace(/\.\d+/g, ""));
  const min =
    parts.length >= 2 ? toFormattedInt(parts[0]) : toFormattedInt(mainPart);
  const max = parts.length >= 2 ? toFormattedInt(parts[1]) : "";

  let parsedCurrency: string | null = null;
  const upper = salaryRange.toUpperCase();
  if (upper.includes("VND") || upper.includes("₫")) parsedCurrency = "VND";
  else if (upper.includes("EUR") || upper.includes("€")) parsedCurrency = "EUR";
  else if (upper.includes("NOK")) parsedCurrency = "NOK";
  else if (upper.includes("GBP") || upper.includes("£")) parsedCurrency = "GBP";
  else if (upper.includes("SGD")) parsedCurrency = "SGD";
  else if (upper.includes("JPY") || upper.includes("¥") || upper.includes("￥"))
    parsedCurrency = "JPY";
  else if (upper.includes("USD") || upper.includes("$")) parsedCurrency = "USD";

  let parsedPer: string | null = null;
  const lower = salaryRange.toLowerCase();
  if (lower.includes("month") || lower.includes("tháng")) parsedPer = "Month";
  else if (lower.includes("hour") || lower.includes("giờ")) parsedPer = "Hour";
  else if (lower.includes("year") || lower.includes("năm")) parsedPer = "Year";

  return {
    min,
    max,
    currency: parsedCurrency,
    per: parsedPer,
    negotiable: false,
  };
}
