"use client";

import React from "react";
import { Search } from "lucide-react";
import {
  JOB_DEPARTMENT_MAX_LENGTH,
  JOB_LOCATION_MAX_LENGTH,
  JOB_POSTAL_CODE_MAX_LENGTH,
  JOB_TITLE_MAX_LENGTH,
  extractPlainTextFromHtml,
} from "@haihire/shared";
import { AppButton, FieldError } from "@/components/shared";
import { RichTextEditor } from "@/components/shared/rich-text-editor";
import { Input } from "@/components/ui/input";
import { cn } from "cn";
import { useI18n } from "@/i18n";
import type { JobType, ExperienceLevel, WorkplaceType } from "@/types";
import { WizardStepClassificationFields } from "./step-details/wizard-step-classification-fields";
import { WizardStepScheduleHeadcountAccordion } from "./step-details/wizard-step-schedule-headcount-accordion";
import { WizardStepCompensationAccordion } from "./step-details/wizard-step-compensation-accordion";

export type Step1Field =
  | "title"
  | "location"
  | "description"
  | "employmentType"
  | "experienceLevel"
  | "workplace"
  | "currency"
  | "salaryPer"
  | "openings";

export type Step1TouchedState = Record<Step1Field, boolean>;

export interface WizardStepDetailsProps {
  jobTitle: string;
  setJobTitle: (val: string) => void;
  department: string;
  setDepartment: (val: string) => void;
  location: string;
  setLocation: (val: string) => void;
  postalCode: string;
  setPostalCode: (val: string) => void;
  employmentType: JobType | "";
  setEmploymentType: (val: JobType) => void;
  experienceLevel: ExperienceLevel | "";
  setExperienceLevel: (val: ExperienceLevel) => void;
  workplace: WorkplaceType | "";
  setWorkplace: (val: WorkplaceType) => void;
  scheduleOpen: boolean;
  setScheduleOpen: (val: boolean) => void;
  applicationDeadline: string;
  setApplicationDeadline: (val: string) => void;
  startDate: string;
  setStartDate: (val: string) => void;
  openings: string;
  setOpenings: (val: string) => void;
  showOpeningsError: boolean;
  showStartDateError: boolean;
  compensationOpen: boolean;
  setCompensationOpen: (val: boolean) => void;
  payNegotiable: boolean;
  setPayNegotiable: (val: boolean) => void;
  minSalary: string;
  setMinSalary: (val: string) => void;
  maxSalary: string;
  setMaxSalary: (val: string) => void;
  currency: string;
  setCurrency: (val: string) => void;
  salaryPer: string;
  setSalaryPer: (val: string) => void;
  description: string;
  setDescription: (val: string) => void;
  setTouched: React.Dispatch<React.SetStateAction<Step1TouchedState>>;
  showTitleError: boolean;
  showLocationError: boolean;
  showEmploymentTypeError: boolean;
  showExperienceLevelError: boolean;
  showWorkplaceError: boolean;
  hasSalaryData: boolean;
  showCurrencyError: boolean;
  showSalaryPerError: boolean;
  showSalaryLimitError: boolean;
  showSalaryRangeError: boolean;
  showDescriptionError: boolean;
  isDescriptionValid: boolean;
  onContinue: () => void;
  onCancel: () => void;
}

export function WizardStepDetails({
  jobTitle,
  setJobTitle,
  department,
  setDepartment,
  location,
  setLocation,
  postalCode,
  setPostalCode,
  employmentType,
  setEmploymentType,
  experienceLevel,
  setExperienceLevel,
  workplace,
  setWorkplace,
  scheduleOpen,
  setScheduleOpen,
  applicationDeadline,
  setApplicationDeadline,
  startDate,
  setStartDate,
  openings,
  setOpenings,
  showOpeningsError,
  showStartDateError,
  compensationOpen,
  setCompensationOpen,
  payNegotiable,
  setPayNegotiable,
  minSalary,
  setMinSalary,
  maxSalary,
  setMaxSalary,
  currency,
  setCurrency,
  salaryPer,
  setSalaryPer,
  description,
  setDescription,
  setTouched,
  showTitleError,
  showLocationError,
  showEmploymentTypeError,
  showExperienceLevelError,
  showWorkplaceError,
  hasSalaryData,
  showCurrencyError,
  showSalaryPerError,
  showSalaryLimitError,
  showSalaryRangeError,
  showDescriptionError,
  isDescriptionValid,
  onContinue,
  onCancel,
}: WizardStepDetailsProps) {
  const { t } = useI18n();
  const descriptionCharCount = extractPlainTextFromHtml(description).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          {t("jobs.wizard.jobDetailsTitle")}
        </h1>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          {t("jobs.wizard.jobDetailsDesc")}
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-5 bg-card text-card-foreground p-4 sm:p-6 rounded-xl border border-border shadow-xs">
          {/* Field 1 & 1.5: Job Title & Department */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8">
              <label
                htmlFor="wizard-job-title"
                className="block text-xs font-medium text-foreground mb-1.5"
              >
                {t("jobs.wizard.jobTitleLabel")}{" "}
                <span className="text-destructive">*</span>
              </label>
              <Input
                id="wizard-job-title"
                type="text"
                maxLength={JOB_TITLE_MAX_LENGTH}
                placeholder={t("jobs.wizard.placeholders.title")}
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                onBlur={() => setTouched((prev) => ({ ...prev, title: true }))}
                aria-invalid={showTitleError}
                aria-describedby={
                  showTitleError ? "wizard-job-title-error" : undefined
                }
                className={cn(
                  "transition-colors",
                  showTitleError &&
                    "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
                )}
                required
              />
              <FieldError
                id="wizard-job-title-error"
                message={
                  showTitleError ? t("jobs.wizard.errors.titleRequired") : null
                }
                className="mt-1"
              />
            </div>

            <div className="lg:col-span-4">
              <label
                htmlFor="wizard-job-department"
                className="block text-xs font-medium text-foreground mb-1.5"
              >
                {t("jobs.wizard.departmentLabel")}{" "}
                <span className="text-muted-foreground font-normal">
                  ({t("common.optional")})
                </span>
              </label>
              <Input
                id="wizard-job-department"
                type="text"
                maxLength={JOB_DEPARTMENT_MAX_LENGTH}
                placeholder={t("jobs.wizard.placeholders.department")}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
              <p className="text-xs text-muted-foreground mt-1">
                {t("jobs.wizard.departmentHint")}
              </p>
            </div>
          </div>

          {/* Field 2 & 3: Location & Postal Code */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8">
              <label
                htmlFor="wizard-job-location"
                className="block text-xs font-medium text-foreground mb-1.5"
              >
                {t("jobs.wizard.locationLabel")}{" "}
                <span className="text-destructive">*</span>
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="wizard-job-location"
                  type="text"
                  maxLength={JOB_LOCATION_MAX_LENGTH}
                  placeholder={t("jobs.wizard.placeholders.location")}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  onBlur={() =>
                    setTouched((prev) => ({ ...prev, location: true }))
                  }
                  aria-invalid={showLocationError}
                  aria-describedby={
                    showLocationError ? "wizard-job-location-error" : undefined
                  }
                  className={cn(
                    "pl-9 transition-colors",
                    showLocationError &&
                      "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
                  )}
                  required
                />
              </div>
              {showLocationError ? (
                <FieldError
                  id="wizard-job-location-error"
                  message={t("jobs.wizard.locationErrorHelp")}
                  className="mt-1"
                />
              ) : (
                <p className="text-xs text-muted-foreground mt-1">
                  {t("jobs.wizard.locationDesc")}
                </p>
              )}
            </div>

            <div className="lg:col-span-4">
              <label
                htmlFor="wizard-job-postal-code"
                className="block text-xs font-medium text-foreground mb-1.5"
              >
                {t("jobs.wizard.postalCodeLabel")}{" "}
                <span className="text-muted-foreground font-normal">
                  ({t("common.optional")})
                </span>
              </label>
              <Input
                id="wizard-job-postal-code"
                type="text"
                maxLength={JOB_POSTAL_CODE_MAX_LENGTH}
                placeholder={t("jobs.wizard.placeholders.postalCode")}
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
              />
              <p className="text-xs text-muted-foreground mt-1">
                {t("jobs.wizard.pickLocationFirst")}
              </p>
            </div>
          </div>

          {/* Field 4, 5, 6: Employment type, Experience level, Workplace */}
          <WizardStepClassificationFields
            employmentType={employmentType}
            setEmploymentType={setEmploymentType}
            experienceLevel={experienceLevel}
            setExperienceLevel={setExperienceLevel}
            workplace={workplace}
            setWorkplace={setWorkplace}
            showEmploymentTypeError={showEmploymentTypeError}
            showExperienceLevelError={showExperienceLevelError}
            showWorkplaceError={showWorkplaceError}
            setTouched={setTouched}
          />

          {/* Field 8: Unified Description (WYSIWYG) */}
          <div role="group" aria-labelledby="wizard-description-label">
            <span
              id="wizard-description-label"
              className="block text-xs font-medium text-foreground mb-1.5"
            >
              {t("jobs.wizard.descriptionTitle")}{" "}
              <span className="text-destructive">*</span>
            </span>
            <RichTextEditor
              value={description}
              onChange={setDescription}
              onBlur={() =>
                setTouched((prev) => ({ ...prev, description: true }))
              }
              placeholder={t("jobs.wizard.placeholders.description")}
              ariaLabel={t("jobs.wizard.descriptionTitle")}
              hasError={showDescriptionError}
            />
            <div className="flex items-center justify-between text-xs mt-1">
              {showDescriptionError ? (
                <FieldError
                  id="wizard-description-error"
                  message={t("jobs.wizard.errors.descRequired")}
                  className="mt-0"
                />
              ) : (
                <span className="text-muted-foreground">
                  {t("jobs.wizard.descriptionHelpText")}
                </span>
              )}
              <span
                className={
                  showDescriptionError
                    ? "text-destructive font-semibold shrink-0 ml-2"
                    : isDescriptionValid
                      ? "text-emerald-600 dark:text-emerald-400 font-semibold shrink-0 ml-2"
                      : "text-muted-foreground font-medium shrink-0 ml-2"
                }
              >
                {descriptionCharCount > 0
                  ? `${descriptionCharCount} ${t("jobs.wizard.charsCount")}`
                  : t("common.required")}
              </span>
            </div>
          </div>
        </div>

        {/* Sticky Operational Sidebar: Schedule, Headcount & Compensation */}
        <div className="xl:col-span-4 space-y-5 xl:sticky xl:top-6">
          <WizardStepScheduleHeadcountAccordion
            scheduleOpen={scheduleOpen}
            setScheduleOpen={setScheduleOpen}
            applicationDeadline={applicationDeadline}
            setApplicationDeadline={setApplicationDeadline}
            startDate={startDate}
            setStartDate={setStartDate}
            openings={openings}
            setOpenings={setOpenings}
            showOpeningsError={showOpeningsError}
            showStartDateError={showStartDateError}
            setTouched={setTouched}
          />

          <WizardStepCompensationAccordion
            compensationOpen={compensationOpen}
            setCompensationOpen={setCompensationOpen}
            payNegotiable={payNegotiable}
            setPayNegotiable={setPayNegotiable}
            minSalary={minSalary}
            setMinSalary={setMinSalary}
            maxSalary={maxSalary}
            setMaxSalary={setMaxSalary}
            currency={currency}
            setCurrency={setCurrency}
            salaryPer={salaryPer}
            setSalaryPer={setSalaryPer}
            hasSalaryData={hasSalaryData}
            showCurrencyError={showCurrencyError}
            showSalaryPerError={showSalaryPerError}
            showSalaryLimitError={showSalaryLimitError}
            showSalaryRangeError={showSalaryRangeError}
            setTouched={setTouched}
          />
        </div>
      </div>

      {/* Bottom Step 1 Actions */}
      <div className="hidden sm:flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
        <AppButton
          type="button"
          variant="ghost"
          onClick={onCancel}
          className="text-muted-foreground hover:text-foreground"
        >
          {t("common.cancel")}
        </AppButton>

        <div className="flex flex-wrap items-center gap-2.5">
          <AppButton type="button" onClick={onContinue}>
            {t("common.next")}
          </AppButton>
        </div>
      </div>
    </div>
  );
}
