"use client";

import type { FormEvent, ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  CANDIDATE_DISPLAY_NAME_MAX_LENGTH,
  CANDIDATE_PHONE_MAX_DIGITS,
  CANDIDATE_PHONE_MAX_INPUT_LENGTH,
  CANDIDATE_PHONE_MIN_DIGITS,
  EMAIL_MAX_LENGTH,
  USER_NAME_MAX_LENGTH,
  canonicalizeCandidatePhone,
  filterCandidatePhoneInput,
  isValidEmail,
  parseCandidatePhone,
} from "@haihire/shared";
import { CandidateDuplicateAlert } from "@/components/candidates/candidate-duplicate-alert";
import {
  CustomSelect,
  FieldError,
  focusFirstInvalidField,
  FormActionBar,
} from "@/components/shared";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import {
  mapApiFieldErrors,
  type ApiTranslateFn,
  type AppErrorSource,
} from "@/lib/api-error";
import type { CandidateDuplicateCheckResult, Gender } from "@/types";

export type CandidateFormField =
  | "firstName"
  | "lastName"
  | "displayName"
  | "email"
  | "phone"
  | "gender"
  | "dateOfBirth";

export function validateCandidateFormFields(
  input: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  },
  t: ApiTranslateFn,
): Partial<Record<CandidateFormField, string>> {
  const errors: Partial<Record<CandidateFormField, string>> = {};
  if (!input.firstName.trim()) {
    errors.firstName = t("candidates.errors.firstNameRequired");
  }
  if (!input.lastName.trim()) {
    errors.lastName = t("candidates.errors.lastNameRequired");
  }
  if (!input.email.trim() || !isValidEmail(input.email)) {
    errors.email = t("candidates.errors.validEmailRequired");
  }
  if (parseCandidatePhone(input.phone).invalid) {
    errors.phone = t("candidates.errors.validPhoneRequired", {
      minDigits: CANDIDATE_PHONE_MIN_DIGITS,
      maxDigits: CANDIDATE_PHONE_MAX_DIGITS,
    });
  }
  return errors;
}

/**
 * Returns an i18n error message on blur when a non-empty email is invalid.
 */
export function validateCandidateEmailOnBlur(
  email: string,
  t: ApiTranslateFn,
): string | null {
  const trimmed = email.trim();
  if (trimmed && !isValidEmail(trimmed)) {
    return t("candidates.errors.validEmailRequired");
  }
  return null;
}

/**
 * Returns an i18n error message on blur when a non-empty phone number is invalid.
 */
export function validateCandidatePhoneOnBlur(
  phone: string,
  t: ApiTranslateFn,
): string | null {
  const trimmed = phone.trim();
  if (trimmed && parseCandidatePhone(trimmed).invalid) {
    return t("candidates.errors.validPhoneRequired", {
      minDigits: CANDIDATE_PHONE_MIN_DIGITS,
      maxDigits: CANDIDATE_PHONE_MAX_DIGITS,
    });
  }
  return null;
}

export function getCandidateFormFocusConfig(
  idPrefix: "candidate-new" | "candidate-edit",
  isLastFirst: boolean,
): {
  order: readonly CandidateFormField[];
  idMap: Partial<Record<CandidateFormField, string>>;
} {
  const order: readonly CandidateFormField[] = isLastFirst
    ? [
        "lastName",
        "firstName",
        "displayName",
        "email",
        "phone",
        "gender",
        "dateOfBirth",
      ]
    : [
        "firstName",
        "lastName",
        "displayName",
        "email",
        "phone",
        "gender",
        "dateOfBirth",
      ];
  return {
    order,
    idMap: {
      firstName: `${idPrefix}-firstName`,
      lastName: `${idPrefix}-lastName`,
      displayName: `${idPrefix}-displayName`,
      email: `${idPrefix}-email`,
      phone: `${idPrefix}-phone`,
      gender: `${idPrefix}-gender-trigger`,
      dateOfBirth: `${idPrefix}-dob`,
    },
  };
}

export function focusCandidateFormError(
  idPrefix: "candidate-new" | "candidate-edit",
  isLastFirst: boolean,
  errors: Partial<Record<CandidateFormField, string>>,
): void {
  const { order, idMap } = getCandidateFormFocusConfig(idPrefix, isLastFirst);
  focusFirstInvalidField(order, errors, idMap);
}

export function mapCandidateApiErrors(
  err: AppErrorSource,
  t: ApiTranslateFn,
): Partial<Record<CandidateFormField, string>> {
  return mapApiFieldErrors<CandidateFormField>(err, {
    fieldMap: {
      firstName: "firstName",
      lastName: "lastName",
      displayName: "displayName",
      email: "email",
      phone: "phone",
      gender: "gender",
      dateOfBirth: "dateOfBirth",
    },
    codeToField: {
      CANDIDATE_EMAIL_EXISTS: "email",
    },
    translateFieldError: (field, rawMessage) => {
      if (field === "email") return t("candidates.errors.validEmailRequired");
      if (field === "phone")
        return t("candidates.errors.validPhoneRequired", {
          minDigits: CANDIDATE_PHONE_MIN_DIGITS,
          maxDigits: CANDIDATE_PHONE_MAX_DIGITS,
        });
      if (field === "firstName")
        return t("candidates.errors.firstNameRequired");
      if (field === "lastName") return t("candidates.errors.lastNameRequired");
      return rawMessage;
    },
    t,
  });
}

export interface CandidateFormLayoutProps {
  idPrefix: "candidate-new" | "candidate-edit";
  backHref: string;
  backLabel: string;
  title: string;
  subtitle: string;
  isHydrated?: boolean;
  sidebar: ReactNode;
  isLastFirst: boolean;
  firstName: string;
  onFirstNameChange: (value: string) => void;
  lastName: string;
  onLastNameChange: (value: string) => void;
  displayName: string;
  onDisplayNameChange: (value: string) => void;
  email: string;
  onEmailChange: (value: string) => void;
  onEmailBlur?: () => void;
  phone: string;
  onPhoneChange: (value: string) => void;
  onPhoneBlur?: () => void;
  gender: Gender | "NOT_SPECIFIED";
  onGenderChange: (value: Gender | "NOT_SPECIFIED") => void;
  dateOfBirth: string;
  onDateOfBirthChange: (value: string) => void;
  duplicateCheck?: CandidateDuplicateCheckResult;
  fieldErrors?: Partial<Record<CandidateFormField, string>>;
  errorMsg: string;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
  isSubmitting: boolean;
  submitDisabled?: boolean;
  submitLabel: string;
  submitIcon?: ReactNode;
  isDirty?: boolean;
  showDirtyHint?: boolean;
  children?: ReactNode;
}

/**
 * Shared 2-column 4/8 split form layout for Candidate Create and Edit pages.
 */
export function CandidateFormLayout({
  idPrefix,
  backHref,
  backLabel,
  title,
  subtitle,
  isHydrated,
  sidebar,
  isLastFirst,
  firstName,
  onFirstNameChange,
  lastName,
  onLastNameChange,
  displayName,
  onDisplayNameChange,
  email,
  onEmailChange,
  onEmailBlur,
  phone,
  onPhoneChange,
  onPhoneBlur,
  gender,
  onGenderChange,
  dateOfBirth,
  onDateOfBirthChange,
  duplicateCheck,
  fieldErrors = {},
  errorMsg,
  onSubmit,
  onCancel,
  isSubmitting,
  submitDisabled = false,
  submitLabel,
  submitIcon,
  isDirty = false,
  showDirtyHint = false,
  children,
}: CandidateFormLayoutProps) {
  const { t } = useI18n();

  const nameFields: Array<{
    key: "firstName" | "lastName";
    label: string;
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
  }> = isLastFirst
    ? [
        {
          key: "lastName",
          label: t("candidates.lastName"),
          placeholder: t("candidates.placeholders.lastName"),
          value: lastName,
          onChange: onLastNameChange,
        },
        {
          key: "firstName",
          label: t("candidates.firstName"),
          placeholder: t("candidates.placeholders.firstName"),
          value: firstName,
          onChange: onFirstNameChange,
        },
      ]
    : [
        {
          key: "firstName",
          label: t("candidates.firstName"),
          placeholder: t("candidates.placeholders.firstName"),
          value: firstName,
          onChange: onFirstNameChange,
        },
        {
          key: "lastName",
          label: t("candidates.lastName"),
          placeholder: t("candidates.placeholders.lastName"),
          value: lastName,
          onChange: onLastNameChange,
        },
      ];

  return (
    <div className="flex-1 w-full p-4 sm:p-6 space-y-5">
      {/* Back Link */}
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>
      </div>

      {/* Page Title */}
      <div>
        <h1 className="text-xl font-semibold text-foreground">{title}</h1>
        <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
      </div>

      {/* Form: Full-width split layout */}
      <form
        onSubmit={onSubmit}
        noValidate
        data-hydrated={isHydrated ? "true" : undefined}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Left Column: Contextual Sidebar */}
        <div className="lg:col-span-4 lg:sticky lg:top-6 rounded-xl border border-border bg-card p-5 shadow-xs">
          {sidebar}
        </div>

        {/* Right Column: Candidate Details */}
        <div className="lg:col-span-8 rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-5">
          {/* Row 1: Name fields + Display Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {nameFields.map((field) => {
              const errText = fieldErrors[field.key];
              const errId = `${idPrefix}-${field.key}-error`;
              return (
                <div key={field.key} className="space-y-1.5">
                  <label
                    htmlFor={`${idPrefix}-${field.key}`}
                    className="text-xs font-medium text-foreground"
                  >
                    {field.label}{" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <Input
                    id={`${idPrefix}-${field.key}`}
                    maxLength={USER_NAME_MAX_LENGTH}
                    required
                    aria-invalid={Boolean(errText) || undefined}
                    aria-describedby={errText ? errId : undefined}
                    placeholder={field.placeholder}
                    value={field.value}
                    onChange={(e) => field.onChange(e.target.value)}
                    className="h-9 text-xs"
                  />
                  <FieldError id={errId} message={errText} />
                </div>
              );
            })}

            {/* Display Name */}
            <div className="space-y-1.5 sm:col-span-2 xl:col-span-1">
              <label
                htmlFor={`${idPrefix}-displayName`}
                className="text-xs font-medium text-foreground"
              >
                {t("candidates.displayName")}
              </label>
              <Input
                id={`${idPrefix}-displayName`}
                maxLength={CANDIDATE_DISPLAY_NAME_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.displayName) || undefined}
                aria-describedby={
                  fieldErrors.displayName
                    ? `${idPrefix}-displayName-error`
                    : undefined
                }
                placeholder={t("candidates.placeholders.displayName")}
                value={displayName}
                onChange={(e) => onDisplayNameChange(e.target.value)}
                className="h-9 text-xs"
              />
              <FieldError
                id={`${idPrefix}-displayName-error`}
                message={fieldErrors.displayName}
              />
              <p className="text-[11px] text-muted-foreground leading-snug">
                {t("candidates.displayNameHint")}
              </p>
            </div>
          </div>

          {/* Row 2: Email & Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor={`${idPrefix}-email`}
                className="text-xs font-medium text-foreground"
              >
                {t("candidates.email")}{" "}
                <span className="text-destructive" aria-hidden="true">
                  *
                </span>
              </label>
              <Input
                id={`${idPrefix}-email`}
                type="email"
                maxLength={EMAIL_MAX_LENGTH}
                required
                aria-invalid={Boolean(fieldErrors.email) || undefined}
                aria-describedby={
                  fieldErrors.email ? `${idPrefix}-email-error` : undefined
                }
                placeholder={t("candidates.placeholders.email")}
                value={email}
                onChange={(e) => onEmailChange(e.target.value)}
                onBlur={onEmailBlur}
                className="h-9 text-xs"
              />
              <FieldError
                id={`${idPrefix}-email-error`}
                message={fieldErrors.email}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={`${idPrefix}-phone`}
                className="text-xs font-medium text-foreground"
              >
                {t("candidates.phone")}
              </label>
              <Input
                id={`${idPrefix}-phone`}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={CANDIDATE_PHONE_MAX_INPUT_LENGTH}
                aria-invalid={Boolean(fieldErrors.phone) || undefined}
                aria-describedby={
                  fieldErrors.phone ? `${idPrefix}-phone-error` : undefined
                }
                placeholder={t("candidates.placeholders.phone")}
                value={phone}
                onChange={(e) =>
                  onPhoneChange(filterCandidatePhoneInput(e.target.value))
                }
                onBlur={() => {
                  const canonical = canonicalizeCandidatePhone(phone);
                  if (canonical) onPhoneChange(canonical);
                  onPhoneBlur?.();
                }}
                className="h-9 text-xs"
              />
              <FieldError
                id={`${idPrefix}-phone-error`}
                message={fieldErrors.phone}
              />
            </div>
          </div>

          {/* Row 3: Gender & Date of Birth */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor={`${idPrefix}-gender-trigger`}
                className="text-xs font-medium text-foreground"
              >
                {t("candidates.gender")}
              </label>
              <CustomSelect
                id={`${idPrefix}-gender`}
                aria-label={t("candidates.gender")}
                invalid={Boolean(fieldErrors.gender)}
                aria-describedby={
                  fieldErrors.gender ? `${idPrefix}-gender-error` : undefined
                }
                value={gender}
                onChange={(val) =>
                  onGenderChange(val as Gender | "NOT_SPECIFIED")
                }
                options={[
                  {
                    value: "NOT_SPECIFIED",
                    label: t("candidates.notSpecified"),
                  },
                  { value: "MALE", label: t("candidates.male") },
                  { value: "FEMALE", label: t("candidates.female") },
                  { value: "OTHER", label: t("candidates.otherGender") },
                ]}
                className="w-full"
                triggerClassName="h-9 text-xs font-normal"
              />
              <FieldError
                id={`${idPrefix}-gender-error`}
                message={fieldErrors.gender}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={`${idPrefix}-dob`}
                className="text-xs font-medium text-foreground"
              >
                {t("candidates.dateOfBirth")}
              </label>
              <Input
                id={`${idPrefix}-dob`}
                type="date"
                aria-invalid={Boolean(fieldErrors.dateOfBirth) || undefined}
                aria-describedby={
                  fieldErrors.dateOfBirth ? `${idPrefix}-dob-error` : undefined
                }
                placeholder={t("candidates.placeholders.dob")}
                value={dateOfBirth}
                onChange={(e) => onDateOfBirthChange(e.target.value)}
                className="h-9 text-xs"
              />
              <FieldError
                id={`${idPrefix}-dob-error`}
                message={fieldErrors.dateOfBirth}
              />
            </div>
          </div>

          <CandidateDuplicateAlert result={duplicateCheck} mode="form" />

          {/* Error Message Display */}
          {errorMsg && (
            <div
              id={`${idPrefix}-error`}
              role="alert"
              aria-live="assertive"
              className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-xs font-medium"
            >
              {errorMsg}
            </div>
          )}

          {/* Form Actions */}
          <FormActionBar
            onCancel={onCancel}
            cancelDisabled={isSubmitting}
            submitLabel={submitLabel}
            submitIcon={submitIcon}
            isSubmitting={isSubmitting}
            submitDisabled={
              submitDisabled || Boolean(duplicateCheck?.hasBlockingDuplicate)
            }
            isDirty={isDirty}
            showDirtyHint={showDirtyHint}
            className="pt-1 border-t-0"
          />
        </div>
      </form>

      {children}
    </div>
  );
}
