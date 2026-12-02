"use client";

import type { FormEvent, ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  CANDIDATE_PHONE_MAX_INPUT_LENGTH,
  canonicalizeCandidatePhone,
  filterCandidatePhoneInput,
} from "@haihire/shared";
import { CandidateDuplicateAlert } from "@/components/candidates/candidate-duplicate-alert";
import { CustomSelect } from "@/components/shared/custom-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import type { CandidateDuplicateCheckResult, Gender } from "@/types";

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
  phone: string;
  onPhoneChange: (value: string) => void;
  gender: Gender | "NOT_SPECIFIED";
  onGenderChange: (value: Gender | "NOT_SPECIFIED") => void;
  dateOfBirth: string;
  onDateOfBirthChange: (value: string) => void;
  duplicateCheck?: CandidateDuplicateCheckResult;
  errorMsg: string;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
  isSubmitting: boolean;
  submitDisabled?: boolean;
  submitLabel: string;
  submitIcon?: ReactNode;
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
  phone,
  onPhoneChange,
  gender,
  onGenderChange,
  dateOfBirth,
  onDateOfBirthChange,
  duplicateCheck,
  errorMsg,
  onSubmit,
  onCancel,
  isSubmitting,
  submitDisabled = false,
  submitLabel,
  submitIcon,
  children,
}: CandidateFormLayoutProps) {
  const { t } = useI18n();

  const nameFields = isLastFirst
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
            {nameFields.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <label
                  htmlFor={`${idPrefix}-${field.key}`}
                  className="text-xs font-medium text-foreground"
                >
                  {field.label} <span className="text-destructive">*</span>
                </label>
                <Input
                  id={`${idPrefix}-${field.key}`}
                  required
                  placeholder={field.placeholder}
                  value={field.value}
                  onChange={(e) => field.onChange(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            ))}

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
                placeholder={t("candidates.placeholders.displayName")}
                value={displayName}
                onChange={(e) => onDisplayNameChange(e.target.value)}
                className="h-9 text-xs"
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
                <span className="text-destructive">*</span>
              </label>
              <Input
                id={`${idPrefix}-email`}
                type="email"
                required
                placeholder={t("candidates.placeholders.email")}
                value={email}
                onChange={(e) => onEmailChange(e.target.value)}
                className="h-9 text-xs"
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
                placeholder={t("candidates.placeholders.phone")}
                value={phone}
                onChange={(e) =>
                  onPhoneChange(filterCandidatePhoneInput(e.target.value))
                }
                onBlur={() => {
                  const canonical = canonicalizeCandidatePhone(phone);
                  if (canonical) onPhoneChange(canonical);
                }}
                className="h-9 text-xs"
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
                placeholder={t("candidates.placeholders.dob")}
                value={dateOfBirth}
                onChange={(e) => onDateOfBirthChange(e.target.value)}
                className="h-9 text-xs"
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
          <div className="flex items-center justify-end gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onCancel}
              className="h-9 px-4 text-xs font-medium cursor-pointer"
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={
                isSubmitting ||
                submitDisabled ||
                Boolean(duplicateCheck?.hasBlockingDuplicate)
              }
              className="h-9 px-4 text-xs font-semibold gap-1.5 cursor-pointer"
            >
              {submitIcon}
              <span>{submitLabel}</span>
            </Button>
          </div>
        </div>
      </form>

      {children}
    </div>
  );
}
