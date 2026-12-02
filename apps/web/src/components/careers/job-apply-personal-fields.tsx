"use client";

import {
  CANDIDATE_PHONE_MAX_INPUT_LENGTH,
  canonicalizeCandidatePhone,
  filterCandidatePhoneInput,
} from "@haihire/shared";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";

interface JobApplyPersonalFieldsProps {
  isLastFirst: boolean;
  firstName: string;
  onFirstNameChange: (value: string) => void;
  lastName: string;
  onLastNameChange: (value: string) => void;
  candidateEmail: string;
  onEmailChange: (value: string) => void;
  candidatePhone: string;
  onPhoneChange: (value: string) => void;
  phoneMode: "hidden" | "optional" | "required";
}

export function JobApplyPersonalFields({
  isLastFirst,
  firstName,
  onFirstNameChange,
  lastName,
  onLastNameChange,
  candidateEmail,
  onEmailChange,
  candidatePhone,
  onPhoneChange,
  phoneMode,
}: JobApplyPersonalFieldsProps) {
  const { t } = useI18n();

  const nameFields = isLastFirst
    ? [
        {
          id: "career-lastName",
          label: t("careers.lastName"),
          placeholder: t("careers.placeholders.lastName"),
          value: lastName,
          onChange: onLastNameChange,
        },
        {
          id: "career-firstName",
          label: t("careers.firstName"),
          placeholder: t("careers.placeholders.firstName"),
          value: firstName,
          onChange: onFirstNameChange,
        },
      ]
    : [
        {
          id: "career-firstName",
          label: t("careers.firstName"),
          placeholder: t("careers.placeholders.firstName"),
          value: firstName,
          onChange: onFirstNameChange,
        },
        {
          id: "career-lastName",
          label: t("careers.lastName"),
          placeholder: t("careers.placeholders.lastName"),
          value: lastName,
          onChange: onLastNameChange,
        },
      ];

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-foreground">
        {t("careers.personalInfoSectionTitle")}
      </h3>

      {/* Name inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {nameFields.map((field) => (
          <div key={field.id} className="space-y-1.5">
            <label
              htmlFor={field.id}
              className="text-xs font-medium text-foreground"
            >
              {field.label} <span className="text-rose-500">*</span>
            </label>
            <Input
              id={field.id}
              type="text"
              required
              placeholder={field.placeholder}
              value={field.value}
              onChange={(e) => field.onChange(e.target.value)}
              className="h-10 text-xs rounded-md bg-background"
            />
          </div>
        ))}
      </div>

      {/* Email & Phone */}
      <div
        className={
          phoneMode !== "hidden"
            ? "grid grid-cols-1 sm:grid-cols-2 gap-4"
            : "space-y-4"
        }
      >
        <div className="space-y-1.5">
          <label
            htmlFor="career-email"
            className="text-xs font-medium text-foreground"
          >
            {t("careers.email")} <span className="text-rose-500">*</span>
          </label>
          <Input
            id="career-email"
            type="email"
            required
            placeholder={t("careers.placeholders.email")}
            value={candidateEmail}
            onChange={(e) => onEmailChange(e.target.value)}
            className="h-10 text-xs rounded-md bg-background"
          />
        </div>

        {phoneMode !== "hidden" && (
          <div className="space-y-1.5">
            <label
              htmlFor="career-phone"
              className="text-xs font-medium text-foreground"
            >
              {phoneMode === "required" ? (
                <>
                  {t("careers.phoneRequiredLabel")}{" "}
                  <span className="text-rose-500">*</span>
                </>
              ) : (
                t("careers.phone")
              )}
            </label>
            <Input
              id="career-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={CANDIDATE_PHONE_MAX_INPUT_LENGTH}
              required={phoneMode === "required"}
              placeholder={t("careers.placeholders.phone")}
              value={candidatePhone}
              onChange={(e) =>
                onPhoneChange(filterCandidatePhoneInput(e.target.value))
              }
              onBlur={() => {
                const canonical = canonicalizeCandidatePhone(candidatePhone);
                if (canonical) onPhoneChange(canonical);
              }}
              className="h-10 text-xs rounded-md bg-background"
            />
          </div>
        )}
      </div>
    </div>
  );
}
