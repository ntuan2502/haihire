"use client";

import { FileText, FileUp, Lock } from "lucide-react";
import {
  COVER_LETTER_MAX_LENGTH,
  MAX_RESUME_FILE_SIZE_MB,
  formatNumberWithSeparators,
} from "@haihire/shared";
import { useI18n } from "@/i18n";
import type { ApplicationFormFieldMode } from "./types";
import { FieldModeSegmentedControl } from "./wizard-form-question-item";

interface WizardStepFormStandardFieldsProps {
  isLastFirst: boolean;
  phoneSetting: ApplicationFormFieldMode;
  setPhoneSetting: (s: ApplicationFormFieldMode) => void;
  resumeSetting: ApplicationFormFieldMode;
  setResumeSetting: (s: ApplicationFormFieldMode) => void;
  coverLetterSetting: ApplicationFormFieldMode;
  setCoverLetterSetting: (s: ApplicationFormFieldMode) => void;
}

export function WizardStepFormStandardFields({
  isLastFirst,
  phoneSetting,
  setPhoneSetting,
  resumeSetting,
  setResumeSetting,
  coverLetterSetting,
  setCoverLetterSetting,
}: WizardStepFormStandardFieldsProps) {
  const { t, locale } = useI18n();

  const nameFieldRows = isLastFirst
    ? [
        { key: "lastName", label: t("jobs.wizard.lastNameLabel") },
        { key: "firstName", label: t("jobs.wizard.firstNameLabel") },
      ]
    : [
        { key: "firstName", label: t("jobs.wizard.firstNameLabel") },
        { key: "lastName", label: t("jobs.wizard.lastNameLabel") },
      ];

  const fieldModeLabels = {
    hidden: t("jobs.wizard.hiddenOption"),
    optional: t("jobs.wizard.optionalOption"),
    required: t("jobs.wizard.requiredOption"),
  };

  return (
    <>
      {/* Section 1: Personal Information */}
      <div className="space-y-4 bg-card text-card-foreground p-4 sm:p-6 rounded-xl border border-border shadow-xs">
        <h3 className="text-xs font-semibold text-foreground">
          {t("jobs.wizard.personalInfoTitle")}
        </h3>

        <div className="space-y-2.5">
          {nameFieldRows.map((row) => (
            <div
              key={row.key}
              className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/40"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                <span>{row.label}</span>
                <Lock
                  className="h-3 w-3 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-secondary text-secondary-foreground text-[10px] font-semibold">
                {t("jobs.wizard.mandatoryBadge")}
              </span>
            </div>
          ))}

          <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/40">
            <div className="flex items-center gap-2 text-xs font-medium text-foreground">
              <span>{t("jobs.wizard.emailLabel")}</span>
              <Lock
                className="h-3 w-3 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-secondary text-secondary-foreground text-[10px] font-semibold">
              {t("jobs.wizard.mandatoryBadge")}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg border border-border bg-background">
            <div>
              <span className="text-xs font-semibold text-foreground">
                {t("jobs.wizard.phoneLabel")}
              </span>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {t("jobs.wizard.phoneChooseHint")}
              </p>
            </div>

            <FieldModeSegmentedControl
              value={phoneSetting}
              onChange={setPhoneSetting}
              ariaLabel={t("jobs.wizard.phoneLabel")}
              labels={fieldModeLabels}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Documents */}
      <div className="space-y-4 bg-card text-card-foreground p-4 sm:p-6 rounded-xl border border-border shadow-xs">
        <h3 className="text-xs font-semibold text-foreground">
          {t("jobs.wizard.documentsTitle")}
        </h3>

        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg border border-border bg-background">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted text-muted-foreground shrink-0">
                <FileUp className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <span className="text-xs font-semibold text-foreground">
                  {t("jobs.wizard.resumeCvTitle")}
                </span>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {t("jobs.wizard.resumeCvDesc", {
                    size: MAX_RESUME_FILE_SIZE_MB,
                  })}
                </p>
              </div>
            </div>

            <FieldModeSegmentedControl
              value={resumeSetting}
              onChange={setResumeSetting}
              ariaLabel={t("jobs.wizard.resumeCvTitle")}
              labels={fieldModeLabels}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg border border-border bg-background">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted text-muted-foreground shrink-0">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <span className="text-xs font-semibold text-foreground">
                  {t("jobs.wizard.coverLetterTitle")}
                </span>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {t("jobs.wizard.coverLetterDesc", {
                    max: formatNumberWithSeparators(COVER_LETTER_MAX_LENGTH, {
                      locale,
                    }),
                  })}
                </p>
              </div>
            </div>

            <FieldModeSegmentedControl
              value={coverLetterSetting}
              onChange={setCoverLetterSetting}
              ariaLabel={t("jobs.wizard.coverLetterTitle")}
              labels={fieldModeLabels}
            />
          </div>
        </div>
      </div>
    </>
  );
}
