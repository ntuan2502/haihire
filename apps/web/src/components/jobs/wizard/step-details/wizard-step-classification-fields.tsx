"use client";

import { CustomSelect, FieldError } from "@/components/shared";
import { useI18n } from "@/i18n";
import {
  getExperienceLevelOptions,
  getJobTypeOptions,
  getWorkplaceOptions,
} from "@/lib/jobs";
import type { JobType, ExperienceLevel, WorkplaceType } from "@/types";
import type { Step1TouchedState } from "../wizard-step-details";

interface WizardStepClassificationFieldsProps {
  employmentType: JobType | "";
  setEmploymentType: (val: JobType) => void;
  experienceLevel: ExperienceLevel | "";
  setExperienceLevel: (val: ExperienceLevel) => void;
  workplace: WorkplaceType | "";
  setWorkplace: (val: WorkplaceType) => void;
  showEmploymentTypeError: boolean;
  showExperienceLevelError: boolean;
  showWorkplaceError: boolean;
  setTouched: React.Dispatch<React.SetStateAction<Step1TouchedState>>;
}

export function WizardStepClassificationFields({
  employmentType,
  setEmploymentType,
  experienceLevel,
  setExperienceLevel,
  workplace,
  setWorkplace,
  showEmploymentTypeError,
  showExperienceLevelError,
  showWorkplaceError,
  setTouched,
}: WizardStepClassificationFieldsProps) {
  const { t } = useI18n();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
      <div>
        <label
          htmlFor="wizard-employment-type-trigger"
          className="block text-xs font-medium text-foreground mb-1.5"
        >
          {t("jobs.wizard.employmentTypeLabel")}{" "}
          <span className="text-destructive">*</span>
        </label>
        <CustomSelect
          id="wizard-employment-type"
          aria-label={t("jobs.wizard.employmentTypeLabel")}
          aria-describedby={
            showEmploymentTypeError ? "wizard-employment-type-error" : undefined
          }
          invalid={showEmploymentTypeError}
          value={employmentType || ""}
          onChange={(val) => {
            setEmploymentType(val as JobType);
            setTouched((prev) => ({ ...prev, employmentType: true }));
          }}
          placeholder={t("jobs.wizard.selectEmploymentType")}
          options={getJobTypeOptions(t)}
          className="w-full"
          triggerClassName="w-full h-9 font-normal"
        />
        <FieldError
          id="wizard-employment-type-error"
          message={
            showEmploymentTypeError
              ? t("jobs.wizard.employmentTypeError")
              : null
          }
          className="mt-1"
        />
      </div>

      <div>
        <label
          htmlFor="wizard-experience-level-trigger"
          className="block text-xs font-medium text-foreground mb-1.5"
        >
          {t("jobs.wizard.experienceLevelLabel")}{" "}
          <span className="text-destructive">*</span>
        </label>
        <CustomSelect
          id="wizard-experience-level"
          aria-label={t("jobs.wizard.experienceLevelLabel")}
          aria-describedby={
            showExperienceLevelError
              ? "wizard-experience-level-error"
              : undefined
          }
          invalid={showExperienceLevelError}
          value={experienceLevel || ""}
          onChange={(val) => {
            setExperienceLevel(val as ExperienceLevel);
            setTouched((prev) => ({ ...prev, experienceLevel: true }));
          }}
          placeholder={t("jobs.wizard.selectExperienceLevel")}
          options={getExperienceLevelOptions(t)}
          className="w-full"
          triggerClassName="w-full h-9 font-normal"
        />
        <FieldError
          id="wizard-experience-level-error"
          message={
            showExperienceLevelError
              ? t("jobs.wizard.experienceLevelError")
              : null
          }
          className="mt-1"
        />
      </div>

      <div>
        <label
          htmlFor="wizard-workplace-trigger"
          className="block text-xs font-medium text-foreground mb-1.5"
        >
          {t("jobs.wizard.workplaceLabel")}{" "}
          <span className="text-destructive">*</span>
        </label>
        <CustomSelect
          id="wizard-workplace"
          aria-label={t("jobs.wizard.workplaceLabel")}
          aria-describedby={
            showWorkplaceError ? "wizard-workplace-error" : undefined
          }
          invalid={showWorkplaceError}
          value={workplace || ""}
          onChange={(val) => {
            setWorkplace(val as WorkplaceType);
            setTouched((prev) => ({ ...prev, workplace: true }));
          }}
          placeholder={t("jobs.wizard.selectWorkplace")}
          options={getWorkplaceOptions(t)}
          className="w-full"
          triggerClassName="w-full h-9 font-normal"
        />
        <FieldError
          id="wizard-workplace-error"
          message={showWorkplaceError ? t("jobs.wizard.workplaceError") : null}
          className="mt-1"
        />
      </div>
    </div>
  );
}
