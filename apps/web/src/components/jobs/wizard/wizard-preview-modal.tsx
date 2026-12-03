"use client";

import {
  PreviewModal,
  DevicePreviewFrame,
  DevicePreviewSelector,
} from "@/components/shared";
import { JobPublicDetailLayout } from "@/components/careers/job-public-detail-layout";
import { JobApplyFormView } from "@/components/careers/job-apply-form-view";
import type { JobDetailsHeroJob } from "@/components/careers/job-details-hero";
import {
  normalizeSalaryPeriod,
  parseFormattedNumber,
  type SalaryPeriod,
} from "@haihire/shared";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers/localization-provider";
import type {
  ApplicationFormFieldMode,
  Job,
  JobType,
  WorkplaceType,
  ExperienceLevel,
} from "@/types";
import type { ScreeningQuestion } from "./types";

interface WizardPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialJob?: Job | null;
  previewDevice: "desktop" | "tablet" | "mobile";
  setPreviewDevice: (d: "desktop" | "tablet" | "mobile") => void;
  jobTitle: string;
  department: string;
  location: string;
  postalCode?: string;
  employmentType: JobType | null;
  workplace: WorkplaceType | null;
  experienceLevel: ExperienceLevel | null;
  salaryRange?: string;
  payNegotiable?: boolean;
  minSalary?: string;
  maxSalary?: string;
  currency?: string | null;
  salaryPer?: SalaryPeriod | string | null;
  applicationDeadline?: string;
  startDate?: string;
  openings?: number;
  description: string;
  phoneSetting: ApplicationFormFieldMode;
  resumeSetting: ApplicationFormFieldMode;
  coverLetterSetting: ApplicationFormFieldMode;
  screeningQuestions: ScreeningQuestion[];
  orgName?: string;
  orgLogoUrl?: string | null;
}

export function WizardPreviewModal({
  isOpen,
  onClose,
  initialJob: _initialJob,
  previewDevice,
  setPreviewDevice,
  jobTitle,
  department,
  location,
  postalCode,
  employmentType,
  workplace,
  experienceLevel,
  salaryRange,
  payNegotiable,
  minSalary,
  maxSalary,
  currency,
  salaryPer,
  applicationDeadline,
  startDate,
  openings,
  description,
  phoneSetting,
  resumeSetting,
  coverLetterSetting,
  screeningQuestions,
  orgName,
  orgLogoUrl,
}: WizardPreviewModalProps) {
  const { t } = useI18n();
  const { localization } = useLocalization();
  const isLastFirst = localization.nameDisplayOrder === "LAST_FIRST";

  const previewJob: JobDetailsHeroJob & { description?: string | null } = {
    title: jobTitle,
    department: department.trim() || null,
    location,
    postalCode,
    type: employmentType,
    workplace,
    experienceLevel,
    salaryRange,
    salaryNegotiable: payNegotiable,
    salaryMin: minSalary ? parseFormattedNumber(minSalary) : undefined,
    salaryMax: maxSalary ? parseFormattedNumber(maxSalary) : undefined,
    salaryCurrency: currency,
    salaryPeriod: normalizeSalaryPeriod(salaryPer),
    applicationDeadline,
    startDate,
    openings,
    description,
  };

  return (
    <PreviewModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("jobs.wizard.previewModalTitle")}
      badge={
        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-secondary text-secondary-foreground border border-border">
          {t("jobs.wizard.previewLiveBadge")}
        </span>
      }
      size="xl"
      height="h-[90dvh]"
      allowMaximize={true}
      headerActions={
        <DevicePreviewSelector
          device={previewDevice}
          onChange={setPreviewDevice}
        />
      }
    >
      {({ isMaximized }) => (
        <DevicePreviewFrame device={previewDevice} isMaximized={isMaximized}>
          <div className="w-full max-w-4xl mx-auto px-4 @sm:px-6 py-5 @sm:py-8">
            <JobPublicDetailLayout
              job={previewJob}
              orgName={orgName || ""}
              orgLogoUrl={orgLogoUrl}
              descriptionEmptyFallback={t("jobs.wizard.noDescEntered")}
              applyForm={
                <JobApplyFormView
                  preview
                  idPrefix="preview-career"
                  isLastFirst={isLastFirst}
                  phoneMode={phoneSetting}
                  resumeMode={resumeSetting}
                  coverLetterMode={coverLetterSetting}
                  screeningQuestions={screeningQuestions}
                />
              }
            />
          </div>
        </DevicePreviewFrame>
      )}
    </PreviewModal>
  );
}
