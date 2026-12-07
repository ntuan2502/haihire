"use client";

import {
  CANDIDATE_PHONE_MAX_INPUT_LENGTH,
  EMAIL_MAX_LENGTH,
  USER_NAME_MAX_LENGTH,
  canonicalizeCandidatePhone,
  filterCandidatePhoneInput,
} from "@haihire/shared";
import { FieldError } from "@/components/shared";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import type { PublicApplicationFieldErrors } from "./job-apply-helpers";

interface JobApplyPersonalFieldsProps {
  isLastFirst: boolean;
  firstName: string;
  onFirstNameChange: (value: string) => void;
  lastName: string;
  onLastNameChange: (value: string) => void;
  candidateEmail: string;
  onEmailChange: (value: string) => void;
  onEmailBlur?: () => void;
  candidatePhone: string;
  onPhoneChange: (value: string) => void;
  onPhoneBlur?: () => void;
  phoneMode: "hidden" | "optional" | "required";
  fieldErrors?: PublicApplicationFieldErrors;
  disabled?: boolean;
  idPrefix?: string;
}

export function JobApplyPersonalFields({
  isLastFirst,
  firstName,
  onFirstNameChange,
  lastName,
  onLastNameChange,
  candidateEmail,
  onEmailChange,
  onEmailBlur,
  candidatePhone,
  onPhoneChange,
  onPhoneBlur,
  phoneMode,
  fieldErrors = {},
  disabled = false,
  idPrefix = "career",
}: JobApplyPersonalFieldsProps) {
  const { t } = useI18n();

  const nameFields = isLastFirst
    ? [
        {
          id: `${idPrefix}-lastName`,
          fieldKey: "lastName",
          label: t("careers.lastName"),
          placeholder: t("careers.placeholders.lastName"),
          value: lastName,
          onChange: onLastNameChange,
        },
        {
          id: `${idPrefix}-firstName`,
          fieldKey: "firstName",
          label: t("careers.firstName"),
          placeholder: t("careers.placeholders.firstName"),
          value: firstName,
          onChange: onFirstNameChange,
        },
      ]
    : [
        {
          id: `${idPrefix}-firstName`,
          fieldKey: "firstName",
          label: t("careers.firstName"),
          placeholder: t("careers.placeholders.firstName"),
          value: firstName,
          onChange: onFirstNameChange,
        },
        {
          id: `${idPrefix}-lastName`,
          fieldKey: "lastName",
          label: t("careers.lastName"),
          placeholder: t("careers.placeholders.lastName"),
          value: lastName,
          onChange: onLastNameChange,
        },
      ];

  const emailInputId = `${idPrefix}-email`;
  const phoneInputId = `${idPrefix}-phone`;

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-foreground">
        {t("careers.personalInfoSectionTitle")}
      </h3>

      {/* Name inputs */}
      <div className="grid grid-cols-1 @sm:grid-cols-2 gap-4">
        {nameFields.map((field) => {
          const errText = fieldErrors[field.fieldKey];
          const errId = `${field.id}-error`;
          return (
            <div key={field.id} className="space-y-1.5">
              <label
                htmlFor={field.id}
                className="text-xs font-medium text-foreground"
              >
                {field.label}{" "}
                <span className="text-destructive" aria-hidden="true">
                  *
                </span>
              </label>
              <Input
                id={field.id}
                type="text"
                maxLength={USER_NAME_MAX_LENGTH}
                required
                disabled={disabled}
                aria-invalid={Boolean(errText) || undefined}
                aria-describedby={errText ? errId : undefined}
                placeholder={field.placeholder}
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                className="h-10 text-xs rounded-md bg-background disabled:cursor-not-allowed disabled:opacity-80"
              />
              <FieldError id={errId} message={errText} />
            </div>
          );
        })}
      </div>

      {/* Email & Phone */}
      <div
        className={
          phoneMode !== "hidden"
            ? "grid grid-cols-1 @sm:grid-cols-2 gap-4"
            : "space-y-4"
        }
      >
        <div className="space-y-1.5">
          <label
            htmlFor={emailInputId}
            className="text-xs font-medium text-foreground"
          >
            {t("careers.email")}{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </label>
          <Input
            id={emailInputId}
            type="email"
            maxLength={EMAIL_MAX_LENGTH}
            required
            disabled={disabled}
            aria-invalid={Boolean(fieldErrors.email) || undefined}
            aria-describedby={
              fieldErrors.email ? `${emailInputId}-error` : undefined
            }
            placeholder={t("careers.placeholders.email")}
            value={candidateEmail}
            onChange={(e) => onEmailChange(e.target.value)}
            onBlur={onEmailBlur}
            className="h-10 text-xs rounded-md bg-background disabled:cursor-not-allowed disabled:opacity-80"
          />
          <FieldError
            id={`${emailInputId}-error`}
            message={fieldErrors.email}
          />
        </div>

        {phoneMode !== "hidden" && (
          <div className="space-y-1.5">
            <label
              htmlFor={phoneInputId}
              className="text-xs font-medium text-foreground"
            >
              {phoneMode === "required" ? (
                <>
                  {t("careers.phoneRequiredLabel")}{" "}
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                </>
              ) : (
                t("careers.phone")
              )}
            </label>
            <Input
              id={phoneInputId}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={CANDIDATE_PHONE_MAX_INPUT_LENGTH}
              required={phoneMode === "required"}
              disabled={disabled}
              aria-invalid={Boolean(fieldErrors.phone) || undefined}
              aria-describedby={
                fieldErrors.phone ? `${phoneInputId}-error` : undefined
              }
              placeholder={t("careers.placeholders.phone")}
              value={candidatePhone}
              onChange={(e) =>
                onPhoneChange(filterCandidatePhoneInput(e.target.value))
              }
              onBlur={() => {
                const canonical = canonicalizeCandidatePhone(candidatePhone);
                if (canonical) onPhoneChange(canonical);
                onPhoneBlur?.();
              }}
              className="h-10 text-xs rounded-md bg-background disabled:cursor-not-allowed disabled:opacity-80"
            />
            <FieldError
              id={`${phoneInputId}-error`}
              message={fieldErrors.phone}
            />
          </div>
        )}
      </div>
    </div>
  );
}
