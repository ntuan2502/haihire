import {
  CANDIDATE_PHONE_MAX_DIGITS,
  CANDIDATE_PHONE_MIN_DIGITS,
  COVER_LETTER_MAX_LENGTH,
  SCREENING_ANSWER_TEXT_MAX_LENGTH,
  canonicalizeCandidatePhone,
  formatCandidateDisplayName,
  formatNumberWithSeparators,
  isValidDateOnlyString,
  isValidEmail,
  isValidHttpUrl,
  parseCandidatePhone,
  parseFormattedNumber,
  type ScreeningAnswerValue,
  type ScreeningQuestion,
} from "@haihire/shared";

export type PublicApplicationFieldErrors = Partial<Record<string, string>>;

type TranslateFn = (
  key: string,
  params?: Record<string, string | number>,
) => string;

export function isQuestionAnswered(
  q: ScreeningQuestion,
  value: ScreeningAnswerValue | undefined,
  file?: File | null,
): boolean {
  if (q.type === "file_upload") {
    return Boolean(file);
  }
  if (q.type === "yes_no") {
    return typeof value === "boolean";
  }
  if (q.type === "multiple_choice") {
    return Array.isArray(value) && value.length > 0;
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  return typeof value === "string" && value.trim().length > 0;
}

export interface ValidatePublicApplicationInput {
  isLastFirst: boolean;
  firstName: string;
  lastName: string;
  candidateEmail: string;
  candidatePhone: string;
  coverLetter: string;
  phoneMode: "hidden" | "optional" | "required";
  resumeMode: "hidden" | "optional" | "required";
  coverLetterMode: "hidden" | "optional" | "required";
  resumeFile: File | null;
  screeningQuestions: ScreeningQuestion[];
  screeningAnswers: Record<string, ScreeningAnswerValue>;
  screeningFiles: Record<string, File | null>;
  decimalSeparator: "." | ",";
  privacyConsent?: boolean;
}

export function validatePublicApplicationFields(
  input: ValidatePublicApplicationInput,
  t: TranslateFn,
): PublicApplicationFieldErrors {
  const {
    firstName,
    lastName,
    candidateEmail,
    candidatePhone,
    coverLetter,
    phoneMode,
    resumeMode,
    coverLetterMode,
    resumeFile,
    screeningQuestions,
    screeningAnswers,
    screeningFiles,
    decimalSeparator,
    privacyConsent,
  } = input;

  const errors: PublicApplicationFieldErrors = {};

  if (!firstName.trim()) {
    errors.firstName = t("careers.errorFirstName");
  }
  if (!lastName.trim()) {
    errors.lastName = t("careers.errorLastName");
  }
  if (!candidateEmail.trim() || !isValidEmail(candidateEmail)) {
    errors.email = t("careers.errorEmail");
  }
  if (phoneMode === "required" && !candidatePhone.trim()) {
    errors.phone = t("careers.errorPhoneRequired");
  } else if (
    phoneMode !== "hidden" &&
    candidatePhone.trim() &&
    parseCandidatePhone(candidatePhone).invalid
  ) {
    errors.phone = t("careers.errorPhoneInvalid", {
      minDigits: CANDIDATE_PHONE_MIN_DIGITS,
      maxDigits: CANDIDATE_PHONE_MAX_DIGITS,
    });
  }
  if (resumeMode === "required" && !resumeFile) {
    errors.resume = t("careers.errorResume");
  }
  if (coverLetterMode === "required" && !coverLetter.trim()) {
    errors.coverLetter = t("careers.errorCoverLetterRequired");
  } else if (coverLetter.length > COVER_LETTER_MAX_LENGTH) {
    errors.coverLetter = t("validation.maxLength", {
      max: formatNumberWithSeparators(COVER_LETTER_MAX_LENGTH, {
        decimalSeparator,
      }),
    });
  }

  for (const q of screeningQuestions) {
    const answerVal = screeningAnswers[q.id];
    const attachedFile = screeningFiles[q.id] ?? null;
    const key = `screening:${q.id}`;

    if (q.required && !isQuestionAnswered(q, answerVal, attachedFile)) {
      errors[key] = t("careers.errorScreeningRequired", { question: q.text });
      continue;
    }

    if (
      typeof answerVal === "string" &&
      answerVal.length > SCREENING_ANSWER_TEXT_MAX_LENGTH
    ) {
      errors[key] = t("careers.errorScreeningMaxLength", {
        question: q.text,
        max: SCREENING_ANSWER_TEXT_MAX_LENGTH,
      });
      continue;
    }

    if (
      q.type === "number" &&
      typeof answerVal === "string" &&
      answerVal.trim() &&
      parseFormattedNumber(answerVal, { decimalSeparator }) === null
    ) {
      errors[key] = t("careers.errorInvalidNumber", { question: q.text });
      continue;
    }

    if (
      q.type === "date" &&
      typeof answerVal === "string" &&
      answerVal.trim() &&
      !isValidDateOnlyString(answerVal)
    ) {
      errors[key] = t("careers.errorInvalidDate", { question: q.text });
      continue;
    }

    if (
      q.type === "url" &&
      typeof answerVal === "string" &&
      answerVal.trim() &&
      !isValidHttpUrl(answerVal)
    ) {
      errors[key] = t("careers.errorInvalidUrl", { question: q.text });
    }
  }

  if (privacyConsent !== true) {
    errors.privacyConsent = t("careers.errorPrivacyConsentRequired");
  }

  return errors;
}

export function validatePublicApplicationForm(
  input: ValidatePublicApplicationInput,
  t: TranslateFn,
): string | null {
  const errors = validatePublicApplicationFields(input, t);
  if (input.isLastFirst && errors.lastName) return errors.lastName;
  if (!input.isLastFirst && errors.firstName) return errors.firstName;
  const first = Object.values(errors)[0];
  return first ?? null;
}

export interface BuildPublicApplicationFormDataInput {
  jobId: string;
  firstName: string;
  lastName: string;
  candidateEmail: string;
  candidatePhone: string;
  coverLetter: string;
  notes: string;
  phoneMode: "hidden" | "optional" | "required";
  resumeMode: "hidden" | "optional" | "required";
  coverLetterMode: "hidden" | "optional" | "required";
  resumeFile: File | null;
  screeningQuestions: ScreeningQuestion[];
  screeningAnswers: Record<string, ScreeningAnswerValue>;
  screeningFiles: Record<string, File | null>;
  decimalSeparator: "." | ",";
  refParam: string | null;
  privacyConsent?: boolean;
  talentPoolConsent?: boolean;
  captchaToken?: string;
}

export function buildPublicApplicationFormData(
  input: BuildPublicApplicationFormDataInput,
): FormData {
  const formData = new FormData();
  formData.append("jobId", input.jobId);
  formData.append("firstName", input.firstName.trim());
  formData.append("lastName", input.lastName.trim());
  formData.append("candidateEmail", input.candidateEmail.trim());

  if (input.phoneMode !== "hidden" && input.candidatePhone.trim()) {
    const normalizedPhone =
      canonicalizeCandidatePhone(input.candidatePhone) ??
      input.candidatePhone.trim();
    formData.append("candidatePhone", normalizedPhone);
  }
  if (input.coverLetterMode !== "hidden" && input.coverLetter.trim()) {
    formData.append("coverLetter", input.coverLetter.trim());
  }
  if (input.screeningQuestions.length > 0) {
    const payload = input.screeningQuestions.map((q) => {
      if (q.type === "file_upload") {
        const attached = input.screeningFiles[q.id];
        if (attached) {
          formData.append(`screeningFile:${q.id}`, attached);
        }
        return { questionId: q.id, answer: null };
      }
      const rawVal = input.screeningAnswers[q.id];
      if (q.type === "number") {
        return {
          questionId: q.id,
          answer: parseFormattedNumber(
            rawVal as string | number | null | undefined,
            { decimalSeparator: input.decimalSeparator },
          ),
        };
      }
      return {
        questionId: q.id,
        answer: rawVal ?? null,
      };
    });
    formData.append("screeningAnswers", JSON.stringify(payload));
  }
  if (input.notes.trim()) {
    formData.append("notes", input.notes.trim());
  }
  if (input.resumeMode !== "hidden" && input.resumeFile) {
    formData.append("resume", input.resumeFile);
  }
  formData.append("privacyConsent", String(Boolean(input.privacyConsent)));
  formData.append(
    "talentPoolConsent",
    String(Boolean(input.privacyConsent && input.talentPoolConsent)),
  );
  if (input.captchaToken?.trim()) {
    formData.append("captchaToken", input.captchaToken.trim());
  }

  const activeRef =
    input.refParam ||
    (typeof sessionStorage !== "undefined"
      ? sessionStorage.getItem("haihire_sourcing_ref")
      : null);
  if (activeRef) {
    formData.append("ref", activeRef);
  }
  if (typeof document !== "undefined" && document.referrer) {
    formData.append("referrer", document.referrer);
  }
  if (typeof window !== "undefined" && window.location.search) {
    const urlParams = new URLSearchParams(window.location.search);
    const utmMap: Array<[string, string]> = [
      ["utm_source", "utmSource"],
      ["utm_medium", "utmMedium"],
      ["utm_campaign", "utmCampaign"],
      ["utm_term", "utmTerm"],
      ["utm_content", "utmContent"],
    ];
    for (const [paramKey, fieldKey] of utmMap) {
      const val = urlParams.get(paramKey)?.trim();
      if (val) {
        formData.append(fieldKey, val);
      }
    }
  }

  return formData;
}

export function formatSuccessCandidateName(
  firstName: string,
  lastName: string,
  nameDisplayOrder: "LAST_FIRST" | "FIRST_LAST",
): string {
  return formatCandidateDisplayName({ firstName, lastName }, nameDisplayOrder);
}
