import {
  AI_SCORING_CRITERION_KEY_MAX_LENGTH,
  SCREENING_QUESTION_MAX_OPTIONS,
  SCREENING_QUESTION_OPTION_MAX_LENGTH,
  SCREENING_QUESTION_TEXT_MAX_LENGTH,
} from "@haihire/shared";
import {
  normalizeJobApplicationFormConfig,
  normalizeJobScoringConfig,
  type ApplicationFormFieldMode,
  type ExperienceLevel,
  type Job,
  type JobType,
  type SalaryPeriod,
  type WorkplaceType,
} from "@/types";
import { getActiveDefaultCurrency } from "@/lib/utils";
import { formatDateOnlyForInput } from "@/lib/jobs";
import {
  parseSalaryRange,
  type ScoringCriterion,
  type ScreeningQuestion,
} from "../types";

export interface JobWizardSnapshot {
  jobTitle: string;
  department: string;
  location: string;
  postalCode: string;
  employmentType: JobType | "";
  experienceLevel: ExperienceLevel | "";
  workplace: WorkplaceType | "";
  applicationDeadline: string;
  startDate: string;
  openings: string;
  payNegotiable: boolean;
  minSalary: string;
  maxSalary: string;
  currency: string | null;
  salaryPer: SalaryPeriod | null;
  description: string;
  phoneSetting: ApplicationFormFieldMode;
  resumeSetting: ApplicationFormFieldMode;
  coverLetterSetting: ApplicationFormFieldMode;
  screeningQuestions: ScreeningQuestion[];
  criteria: ScoringCriterion[];
  autoScoreApplicants: boolean;
  publishMode: "publish" | "draft" | "closed";
}

export function resolvePublishModeFromStatus(
  status?: string | null,
): "publish" | "draft" | "closed" {
  if (!status || status === "PUBLISHED") return "publish";
  if (status === "CLOSED") return "closed";
  return "draft";
}

export function hasJobSalaryConfig(job?: Job | null): boolean {
  return Boolean(
    job?.salaryRange ||
    job?.salaryNegotiable ||
    job?.salaryMin != null ||
    job?.salaryMax != null,
  );
}

export function buildJobWizardSnapshot(job?: Job | null): JobWizardSnapshot {
  const initialSalary = parseSalaryRange(job);
  const hasSalary = hasJobSalaryConfig(job);
  const formConfig = normalizeJobApplicationFormConfig(
    job?.applicationFormConfig,
  );
  const scoringConfig = normalizeJobScoringConfig(job?.scoringConfig);

  return {
    jobTitle: job?.title || "",
    department: job?.department || "",
    location: job?.location || "",
    postalCode: job?.postalCode || "",
    employmentType: (job?.type as JobType) || "",
    experienceLevel: (job?.experienceLevel as ExperienceLevel) || "",
    workplace: (job?.workplace as WorkplaceType) || "",
    applicationDeadline: formatDateOnlyForInput(job?.applicationDeadline),
    startDate: formatDateOnlyForInput(job?.startDate),
    openings: String(job?.openings ?? 1),
    payNegotiable: hasSalary ? initialSalary.negotiable : false,
    minSalary: hasSalary ? initialSalary.min : "",
    maxSalary: hasSalary ? initialSalary.max : "",
    currency: job
      ? hasSalary
        ? (initialSalary.currency ?? job.salaryCurrency ?? null)
        : null
      : !initialSalary.negotiable
        ? getActiveDefaultCurrency()
        : null,
    salaryPer: hasSalary ? initialSalary.per : null,
    description: job?.description || "",
    phoneSetting: formConfig.phone,
    resumeSetting: formConfig.resume,
    coverLetterSetting: formConfig.coverLetter,
    screeningQuestions: formConfig.screeningQuestions,
    criteria: scoringConfig.criteria,
    autoScoreApplicants: scoringConfig.autoScore,
    publishMode: resolvePublishModeFromStatus(job?.status),
  };
}

export function isWizardSnapshotDirty(
  current: JobWizardSnapshot,
  snapshot: JobWizardSnapshot,
  isEditMode: boolean,
): boolean {
  if (!isEditMode) {
    return Boolean(
      current.jobTitle.trim() ||
      current.department.trim() ||
      current.location.trim() ||
      current.postalCode.trim() ||
      current.employmentType ||
      current.experienceLevel ||
      current.workplace ||
      current.applicationDeadline ||
      current.startDate ||
      current.openings !== "1" ||
      current.payNegotiable ||
      current.minSalary ||
      current.maxSalary ||
      current.description.trim() ||
      current.screeningQuestions.length > 0 ||
      current.criteria.length > 0 ||
      current.autoScoreApplicants,
    );
  }

  return (
    current.jobTitle !== snapshot.jobTitle ||
    current.department !== snapshot.department ||
    current.location !== snapshot.location ||
    current.postalCode !== snapshot.postalCode ||
    current.employmentType !== snapshot.employmentType ||
    current.experienceLevel !== snapshot.experienceLevel ||
    current.workplace !== snapshot.workplace ||
    current.applicationDeadline !== snapshot.applicationDeadline ||
    current.startDate !== snapshot.startDate ||
    current.openings !== snapshot.openings ||
    current.payNegotiable !== snapshot.payNegotiable ||
    current.minSalary !== snapshot.minSalary ||
    current.maxSalary !== snapshot.maxSalary ||
    current.currency !== snapshot.currency ||
    current.salaryPer !== snapshot.salaryPer ||
    current.description !== snapshot.description ||
    current.phoneSetting !== snapshot.phoneSetting ||
    current.resumeSetting !== snapshot.resumeSetting ||
    current.coverLetterSetting !== snapshot.coverLetterSetting ||
    JSON.stringify(current.screeningQuestions) !==
      JSON.stringify(snapshot.screeningQuestions) ||
    JSON.stringify(current.criteria) !== JSON.stringify(snapshot.criteria) ||
    current.autoScoreApplicants !== snapshot.autoScoreApplicants ||
    current.publishMode !== snapshot.publishMode
  );
}

export function generateQuestionId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `q_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateCriterionId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `crit_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `crit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function buildUniqueCriterionKey(
  title: string,
  existingKeys: Iterable<string>,
): string {
  const normalizedBase =
    title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, "d")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, AI_SCORING_CRITERION_KEY_MAX_LENGTH) || "criterion";

  const used = new Set(existingKeys);
  if (!used.has(normalizedBase)) {
    return normalizedBase;
  }

  let index = 2;
  while (true) {
    const suffix = `_${index}`;
    const maxBaseLength = Math.max(
      1,
      AI_SCORING_CRITERION_KEY_MAX_LENGTH - suffix.length,
    );
    const candidate = `${normalizedBase.slice(0, maxBaseLength)}${suffix}`;
    if (!used.has(candidate)) {
      return candidate;
    }
    index += 1;
  }
}

export function normalizeScreeningOptions(
  options?: string[],
): string[] | undefined {
  if (!options || options.length === 0) return undefined;
  const cleaned = options
    .map((opt) => opt.trim().slice(0, SCREENING_QUESTION_OPTION_MAX_LENGTH))
    .filter(Boolean)
    .slice(0, SCREENING_QUESTION_MAX_OPTIONS);
  return cleaned.length > 0 ? cleaned : undefined;
}

export function normalizeScreeningQuestionPayload(
  input: Omit<ScreeningQuestion, "id">,
): Omit<ScreeningQuestion, "id"> | null {
  const trimmedText = input.text
    .trim()
    .slice(0, SCREENING_QUESTION_TEXT_MAX_LENGTH);
  if (!trimmedText) return null;
  const options = normalizeScreeningOptions(input.options);
  return {
    text: trimmedText,
    type: input.type,
    required: input.required,
    ...(options ? { options } : {}),
  };
}
