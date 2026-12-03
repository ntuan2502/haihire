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
import { AlertCircle, Loader2, ShieldCheck } from "lucide-react";
import {
  convertFormattedNumericInputSeparator,
  isValidEmail,
  normalizeJobApplicationFormConfig,
  parseCandidatePhone,
  getLocaleDecimalSeparator,
  type ScreeningAnswerValue,
} from "@haihire/shared";
import { useCreateApplicationMutation } from "@/hooks/use-queries";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { getApiErrorMessage, mapApiFieldErrors } from "@/lib/api-error";
import { focusFirstInvalidField } from "@/components/shared/field-error";
import { validatePdfFile } from "@/lib/utils";
import type { Job } from "@/types";
import {
  buildPublicApplicationFormData,
  validatePublicApplicationFields,
  type PublicApplicationFieldErrors,
} from "./job-apply-helpers";
import { JobApplyDocumentsFields } from "./job-apply-documents-fields";
import { JobApplyPersonalFields } from "./job-apply-personal-fields";
import { JobApplyScreeningFields } from "./job-apply-screening-fields";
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
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<PublicApplicationFieldErrors>(
    {},
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (submitError) setSubmitError(null);
  };

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  const submittingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();

  const resolvePdfError = (file: File): string | null => {
    const err = validatePdfFile(file);
    if (err === "invalidType") return t("careers.fileInvalidType");
    if (err === "tooLarge") return t("careers.fileTooLarge");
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

  const focusFirstPublicFormError = (errors: PublicApplicationFieldErrors) => {
    const order = [
      ...(isLastFirst ? ["lastName", "firstName"] : ["firstName", "lastName"]),
      "email",
      "phone",
      "resume",
      "coverLetter",
      ...screeningQuestions.map((q) => `screening:${q.id}`),
    ];
    const elementIds: Record<string, string> = {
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
    };
    focusFirstInvalidField(order, errors, elementIds);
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
      },
      t,
    );
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      focusFirstPublicFormError(validationErrors);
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
      });

      await applyMutation.mutateAsync(formData);
      setIsSuccess(true);
    } catch (err: unknown) {
      console.error("Apply error:", err);
      const apiFieldErrors = mapApiFieldErrors(err, {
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
        },
        translateFieldError: (field, rawMessage) => {
          if (field === "email") return t("careers.errorEmail");
          if (field === "phone") return t("careers.errorPhoneInvalid");
          if (field === "firstName") return t("careers.errorFirstName");
          if (field === "lastName") return t("careers.errorLastName");
          if (field === "resume") return t("careers.errorResume");
          if (field === "coverLetter")
            return t("careers.errorCoverLetterRequired");
          return rawMessage;
        },
        t,
      });
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors(apiFieldErrors);
        focusFirstPublicFormError(apiFieldErrors);
      } else {
        setSubmitError(getApiErrorMessage(err, t, "careers.errorGeneric"));
      }
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <section className="rounded-xl bg-card text-card-foreground border border-border p-6 sm:p-8 space-y-6">
      <div className="pb-4 border-b border-border/70">
        <h2 className="text-lg font-semibold text-foreground">
          {t("careers.applicationFormTitle")}
        </h2>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1">
          {t("careers.applicationFormSubtitle")}
        </p>
      </div>

      {isSuccess ? (
        <JobApplySuccessState
          firstName={firstName}
          lastName={lastName}
          nameDisplayOrder={nameDisplayOrder}
          jobTitle={job.title}
          orgName={orgName}
          onViewOtherJobs={() => router.push(`/careers/${orgSlug}`)}
        />
      ) : (
        <form
          onSubmit={handleSubmit}
          data-hydrated={isHydrated ? "true" : undefined}
          className="space-y-6"
          noValidate
        >
          {submitError && (
            <div
              role="alert"
              aria-live="assertive"
              className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5"
            >
              <AlertCircle
                className="h-4 w-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          )}

          <JobApplyPersonalFields
            isLastFirst={isLastFirst}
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
                  phone: t("careers.errorPhoneInvalid"),
                }));
              }
            }}
            phoneMode={phoneMode}
            fieldErrors={fieldErrors}
          />

          <JobApplyDocumentsFields
            resumeMode={resumeMode}
            coverLetterMode={coverLetterMode}
            fileInputId={fileInputId}
            fileInputRef={fileInputRef}
            resumeFile={resumeFile}
            fileError={fileError ?? fieldErrors.resume ?? null}
            coverLetterError={fieldErrors.coverLetter ?? null}
            onFileChange={handleFileChange}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClearFile={() => {
              setResumeFile(null);
              clearFieldError("resume");
              if (fileInputRef.current) fileInputRef.current.value = "";
            }}
            coverLetter={coverLetter}
            onCoverLetterChange={(val) => {
              setCoverLetter(val);
              clearFieldError("coverLetter");
            }}
          />

          <JobApplyScreeningFields
            screeningQuestions={screeningQuestions}
            screeningAnswers={screeningAnswers}
            setScreeningAnswers={setScreeningAnswers}
            screeningFiles={screeningFiles}
            screeningFileErrors={screeningFileErrors}
            fieldErrors={fieldErrors}
            onClearFieldError={(questionId) =>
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
          />

          {/* Section 4: Additional Notes & Submit */}
          <div className="pt-6 border-t border-border/70 space-y-4">
            <h3 className="text-sm font-semibold text-foreground">
              {t("careers.additionalNotesSectionTitle")}
            </h3>

            <div className="space-y-1.5">
              <label
                htmlFor="career-notes"
                className="text-xs font-medium text-foreground"
              >
                {t("careers.notes")}
              </label>
              <textarea
                id="career-notes"
                rows={3}
                placeholder={t("careers.placeholders.notes")}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-3 text-xs rounded-md bg-background border border-input focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring transition-colors resize-none"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-2 text-xs text-muted-foreground max-w-xl leading-relaxed">
                <ShieldCheck
                  className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{t("careers.privacyNotice")}</span>
              </div>

              <Button
                type="submit"
                disabled={applyMutation.isPending}
                className="w-full sm:w-auto sm:min-w-[220px] h-11 px-6 rounded-lg text-sm font-medium bg-primary hover:bg-primary/90 text-primary-foreground cursor-pointer disabled:opacity-50 shrink-0"
              >
                {applyMutation.isPending ? (
                  <>
                    <Loader2
                      className="h-4 w-4 mr-2 animate-spin"
                      aria-hidden="true"
                    />
                    {t("careers.submitting")}
                  </>
                ) : (
                  <>{t("careers.submitApplication")}</>
                )}
              </Button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
