"use client";

import {
  useEffect,
  useState,
  useRef,
  useId,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  CANDIDATE_PHONE_MAX_DIGITS,
  CANDIDATE_PHONE_MIN_DIGITS,
  MAX_RESUME_FILE_SIZE_MB,
  convertFormattedNumericInputSeparator,
  isValidEmail,
  normalizeJobApplicationFormConfig,
  parseCandidatePhone,
  getLocaleDecimalSeparator,
  type ScreeningAnswerValue,
} from "@haihire/shared";
import { useCreateApplicationMutation } from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import { useFormErrors } from "@/hooks/use-form-errors";
import { usePublicAuthConfig } from "@/hooks/use-public-auth-config";
import { TurnstileWidget } from "@/components/shared";
import { validatePdfFile } from "@/lib/utils";
import type { Job } from "@/types";
import {
  buildPublicApplicationFormData,
  validatePublicApplicationFields,
} from "./job-apply-helpers";
import { JobApplyFormView } from "./job-apply-form-view";
import { JobApplySuccessState } from "./job-apply-success-state";

interface JobPublicApplyFormProps {
  job: Job;
  orgName: string;
  orgSlug: string;
  nameDisplayOrder: "LAST_FIRST" | "FIRST_LAST";
  refParam: string | null;
}

export function JobPublicApplyForm({
  job,
  orgName,
  orgSlug,
  nameDisplayOrder,
  refParam,
}: JobPublicApplyFormProps) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const decimalSeparator = getLocaleDecimalSeparator(locale);
  const isLastFirst = nameDisplayOrder === "LAST_FIRST";
  const applyMutation = useCreateApplicationMutation();
  const { data: authConfig } = usePublicAuthConfig();

  const formConfig = normalizeJobApplicationFormConfig(
    job.applicationFormConfig,
  );
  const {
    phone: phoneMode,
    resume: resumeMode,
    coverLetter: coverLetterMode,
    screeningQuestions,
  } = formConfig;

  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [candidatePhone, setCandidatePhone] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [screeningAnswers, setScreeningAnswers] = useState<
    Record<string, ScreeningAnswerValue>
  >({});
  const [prevDecimalSeparator, setPrevDecimalSeparator] = useState<"." | ",">(
    decimalSeparator,
  );
  if (prevDecimalSeparator !== decimalSeparator) {
    setPrevDecimalSeparator(decimalSeparator);
    setScreeningAnswers((prev) => {
      let changed = false;
      const next: Record<string, ScreeningAnswerValue> = { ...prev };
      for (const q of screeningQuestions) {
        if (q.type !== "number") continue;
        const current = prev[q.id];
        if (typeof current === "string" && current.trim()) {
          const converted = convertFormattedNumericInputSeparator(
            current,
            prevDecimalSeparator,
            decimalSeparator,
          );
          if (converted !== current) {
            next[q.id] = converted;
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }
  const [screeningFiles, setScreeningFiles] = useState<
    Record<string, File | null>
  >({});
  const [screeningFileErrors, setScreeningFileErrors] = useState<
    Record<string, string | null>
  >({});
  const [notes, setNotes] = useState("");
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [talentPoolConsent, setTalentPoolConsent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const {
    fieldErrors,
    setFieldErrors,
    formError: submitError,
    setFormError: setSubmitError,
    clearFieldError,
    applyValidationErrors,
    applyApiError,
  } = useFormErrors<string>();
  const [isSuccess, setIsSuccess] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  const submittingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();

  const resolvePdfError = (file: File): string | null => {
    const err = validatePdfFile(file);
    if (err === "invalidType") return t("careers.fileInvalidType");
    if (err === "tooLarge")
      return t("careers.fileTooLarge", { size: MAX_RESUME_FILE_SIZE_MB });
    return null;
  };

  const validateAndSetFile = (file?: File) => {
    setFileError(null);
    clearFieldError("resume");
    if (!file) return;
    const error = resolvePdfError(file);
    if (error) {
      setFileError(error);
      return;
    }
    setResumeFile(file);
  };

  const validateAndSetScreeningFile = (questionId: string, file?: File) => {
    setScreeningFileErrors((prev) => ({ ...prev, [questionId]: null }));
    if (!file) return;
    const error = resolvePdfError(file);
    if (error) {
      setScreeningFileErrors((prev) => ({ ...prev, [questionId]: error }));
      return;
    }
    setScreeningFiles((prev) => ({ ...prev, [questionId]: file }));
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    validateAndSetFile(e.target.files?.[0]);
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    validateAndSetFile(e.dataTransfer.files?.[0]);
  };

  const handleToggleMultiOption = (questionId: string, option: string) => {
    setScreeningAnswers((prev) => {
      const current = Array.isArray(prev[questionId])
        ? (prev[questionId] as string[])
        : [];
      const exists = current.includes(option);
      const next = exists
        ? current.filter((item) => item !== option)
        : [...current, option];
      return { ...prev, [questionId]: next };
    });
  };

  const publicFormFocusConfig = {
    order: [
      ...(isLastFirst ? ["lastName", "firstName"] : ["firstName", "lastName"]),
      "email",
      "phone",
      "resume",
      "coverLetter",
      ...screeningQuestions.map((q) => `screening:${q.id}`),
      "privacyConsent",
      "captchaToken",
    ],
    idMap: {
      firstName: "career-firstName",
      lastName: "career-lastName",
      email: "career-email",
      phone: "career-phone",
      resume: fileInputId,
      coverLetter: "career-cover-letter",
      ...Object.fromEntries(
        screeningQuestions.map((q) => [
          `screening:${q.id}`,
          `career-q-${q.id}`,
        ]),
      ),
      privacyConsent: "career-privacy-consent",
      captchaToken: "career-turnstile",
    },
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || applyMutation.isPending) return;
    setSubmitError(null);

    if (!job?.id) return;

    const validationErrors = validatePublicApplicationFields(
      {
        isLastFirst,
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
      },
      t,
    );
    if (authConfig?.turnstileEnabled && !captchaToken) {
      validationErrors.captchaToken = t("auth.captchaRequired");
    }
    if (applyValidationErrors(validationErrors, publicFormFocusConfig)) {
      return;
    }
    setFieldErrors({});

    submittingRef.current = true;
    try {
      const formData = buildPublicApplicationFormData({
        jobId: job.id,
        firstName,
        lastName,
        candidateEmail,
        candidatePhone,
        coverLetter,
        notes,
        phoneMode,
        resumeMode,
        coverLetterMode,
        resumeFile,
        screeningQuestions,
        screeningAnswers,
        screeningFiles,
        decimalSeparator,
        refParam,
        privacyConsent,
        talentPoolConsent,
        captchaToken: captchaToken || undefined,
      });

      await applyMutation.mutateAsync(formData);
      setIsSuccess(true);
    } catch (err: unknown) {
      setCaptchaToken("");
      setCaptchaResetKey((prev) => prev + 1);
      const status = (err as { response?: { status?: number } })?.response
        ?.status;
      if (!status || status >= 500) {
        console.error("Apply error:", err);
      }
      applyApiError(err, {
        fieldMap: {
          firstName: "firstName",
          candidateFirstName: "firstName",
          lastName: "lastName",
          candidateLastName: "lastName",
          email: "email",
          candidateEmail: "email",
          phone: "phone",
          candidatePhone: "phone",
          coverLetter: "coverLetter",
          resume: "resume",
          privacyConsent: "privacyConsent",
          captchaToken: "captchaToken",
        },
        codeToField: {
          CAPTCHA_REQUIRED: "captchaToken",
          CAPTCHA_VERIFICATION_FAILED: "captchaToken",
        },
        translateFieldError: (field, rawMessage) => {
          if (field === "email") return t("careers.errorEmail");
          if (field === "phone")
            return t("careers.errorPhoneInvalid", {
              minDigits: CANDIDATE_PHONE_MIN_DIGITS,
              maxDigits: CANDIDATE_PHONE_MAX_DIGITS,
            });
          if (field === "firstName") return t("careers.errorFirstName");
          if (field === "lastName") return t("careers.errorLastName");
          if (field === "resume") return t("careers.errorResume");
          if (field === "coverLetter")
            return t("careers.errorCoverLetterRequired");
          if (field === "privacyConsent")
            return t("careers.errorPrivacyConsentRequired");
          return rawMessage;
        },
        fallbackKey: "careers.errorGeneric",
        ...publicFormFocusConfig,
        t,
      });
    } finally {
      submittingRef.current = false;
    }
  };

  if (isSuccess) {
    return (
      <section className="rounded-xl bg-card text-card-foreground border border-border p-5 @sm:p-8 space-y-6">
        <div className="pb-4 border-b border-border/70">
          <h2 className="text-lg font-semibold text-foreground">
            {t("careers.applicationFormTitle")}
          </h2>
          <p className="text-xs @sm:text-sm text-muted-foreground mt-1">
            {t("careers.applicationFormSubtitle")}
          </p>
        </div>
        <JobApplySuccessState
          firstName={firstName}
          lastName={lastName}
          nameDisplayOrder={nameDisplayOrder}
          jobTitle={job.title}
          orgName={orgName}
          onViewOtherJobs={() => router.push(`/careers/${orgSlug}`)}
        />
      </section>
    );
  }

  return (
    <JobApplyFormView
      isLastFirst={isLastFirst}
      phoneMode={phoneMode}
      resumeMode={resumeMode}
      coverLetterMode={coverLetterMode}
      screeningQuestions={screeningQuestions}
      firstName={firstName}
      onFirstNameChange={(val) => {
        setFirstName(val);
        clearFieldError("firstName");
      }}
      lastName={lastName}
      onLastNameChange={(val) => {
        setLastName(val);
        clearFieldError("lastName");
      }}
      candidateEmail={candidateEmail}
      onEmailChange={(val) => {
        setCandidateEmail(val);
        clearFieldError("email");
      }}
      onEmailBlur={() => {
        const trimmed = candidateEmail.trim();
        if (trimmed && !isValidEmail(trimmed)) {
          setFieldErrors((prev) => ({
            ...prev,
            email: t("careers.errorEmail"),
          }));
        }
      }}
      candidatePhone={candidatePhone}
      onPhoneChange={(val) => {
        setCandidatePhone(val);
        clearFieldError("phone");
      }}
      onPhoneBlur={() => {
        const trimmed = candidatePhone.trim();
        if (trimmed && parseCandidatePhone(trimmed).invalid) {
          setFieldErrors((prev) => ({
            ...prev,
            phone: t("careers.errorPhoneInvalid", {
              minDigits: CANDIDATE_PHONE_MIN_DIGITS,
              maxDigits: CANDIDATE_PHONE_MAX_DIGITS,
            }),
          }));
        }
      }}
      coverLetter={coverLetter}
      onCoverLetterChange={(val) => {
        setCoverLetter(val);
        clearFieldError("coverLetter");
      }}
      notes={notes}
      onNotesChange={setNotes}
      fileInputId={fileInputId}
      fileInputRef={fileInputRef}
      resumeFile={resumeFile}
      fileError={fileError}
      onFileChange={handleFileChange}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onClearFile={() => {
        setResumeFile(null);
        clearFieldError("resume");
        if (fileInputRef.current) fileInputRef.current.value = "";
      }}
      screeningAnswers={screeningAnswers}
      setScreeningAnswers={setScreeningAnswers}
      screeningFiles={screeningFiles}
      screeningFileErrors={screeningFileErrors}
      onClearScreeningFieldError={(questionId) =>
        clearFieldError(`screening:${questionId}`)
      }
      onValidateAndSetScreeningFile={validateAndSetScreeningFile}
      onClearScreeningFile={(questionId) => {
        setScreeningFiles((prev) => ({ ...prev, [questionId]: null }));
        setScreeningFileErrors((prev) => ({
          ...prev,
          [questionId]: null,
        }));
      }}
      onToggleMultiOption={handleToggleMultiOption}
      privacyConsent={privacyConsent}
      onPrivacyConsentChange={(checked) => {
        setPrivacyConsent(checked);
        clearFieldError("privacyConsent");
      }}
      talentPoolConsent={talentPoolConsent}
      onTalentPoolConsentChange={setTalentPoolConsent}
      aiAssistedScreening={
        job.aiAssistedScreening === true || job.aiAssistedScreening === null
      }
      fieldErrors={fieldErrors}
      submitError={submitError}
      isSubmitting={applyMutation.isPending}
      isHydrated={isHydrated}
      captchaSlot={
        <TurnstileWidget
          id="career-turnstile"
          resetKey={captchaResetKey}
          onToken={(token) => {
            setCaptchaToken(token);
            clearFieldError("captchaToken");
          }}
          onExpire={() => setCaptchaToken("")}
          onError={() => setCaptchaToken("")}
          error={fieldErrors.captchaToken}
        />
      }
      onSubmit={handleSubmit}
    />
  );
}
