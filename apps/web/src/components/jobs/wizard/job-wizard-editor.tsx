"use client";

import { useState } from "react";
import { normalizeSalaryPeriod } from "@haihire/shared";
import { ConfirmDestructiveModal } from "@/components/shared";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/i18n";
import { AlertTriangle } from "lucide-react";
import type { JobType, WorkplaceType, ExperienceLevel } from "@/types";
import {
  type StepId,
  type JobWizardEditorProps,
  WizardHeader,
  WizardStepDetails,
  WizardStepForm,
  WizardStepScoring,
  WizardStepPublish,
  WizardPreviewModal,
  WizardDeleteModal,
} from "./";
import { WizardDraftBanner } from "./components/wizard-draft-banner";
import { WizardMobileFooter } from "./components/wizard-mobile-footer";
import { useJobWizardFormState } from "./hooks/use-job-wizard-form-state";
import { useJobWizardValidation } from "./hooks/use-job-wizard-validation";
import { useJobWizardDraft } from "./hooks/use-job-wizard-draft";
import { useJobWizardSubmit } from "./hooks/use-job-wizard-submit";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes-warning";

export function JobWizardEditor({ mode, initialJob }: JobWizardEditorProps) {
  const { t } = useI18n();
  const { user } = useAuth();
  const canDeleteJob = useHasPermission("job:delete");

  const [currentStep, setCurrentStep] = useState<StepId>(1);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<
    "desktop" | "tablet" | "mobile"
  >("desktop");

  const form = useJobWizardFormState(initialJob);

  const validation = useJobWizardValidation({
    jobTitle: form.jobTitle,
    location: form.location,
    description: form.description,
    employmentType: form.employmentType,
    experienceLevel: form.experienceLevel,
    workplace: form.workplace,
    payNegotiable: form.payNegotiable,
    minSalary: form.minSalary,
    maxSalary: form.maxSalary,
    currency: form.currency,
    salaryPer: form.salaryPer,
    applicationDeadline: form.applicationDeadline,
    startDate: form.startDate,
    openings: form.openings,
  });

  const draft = useJobWizardDraft({
    mode,
    initialJob,
    organizationId: user?.organizationId,
    currentStep,
    setCurrentStep,
    form,
    onResetValidation: validation.resetTouched,
  });

  const submit = useJobWizardSubmit({
    mode,
    initialJob,
    form,
    validation,
    clearStorageDraft: draft.clearStorageDraft,
    setCurrentStep,
  });

  useUnsavedChangesWarning(form.isDirty && !submit.isSaving);

  const steps = [
    {
      id: 1 as StepId,
      label: t("jobs.wizard.steps.details"),
    },
    {
      id: 2 as StepId,
      label: t("jobs.wizard.steps.applicationForm"),
    },
    {
      id: 3 as StepId,
      label: t("jobs.wizard.steps.scoring"),
    },
    {
      id: 4 as StepId,
      label:
        mode === "create"
          ? t("jobs.wizard.steps.publishDistribute")
          : t("jobs.wizard.steps.publishStatus"),
    },
  ];

  const expandInvalidStep1Accordions = () => {
    if (validation.hasScheduleErrors) {
      form.setScheduleOpen(true);
    }
    if (validation.hasCompensationErrors) {
      form.setCompensationOpen(true);
    }
  };

  const handleStepClick = (stepId: StepId) => {
    if (stepId !== 1 && !validation.isStep1Valid) {
      validation.touchAllStep1();
      expandInvalidStep1Accordions();
      setCurrentStep(1);
      return;
    }
    setCurrentStep(stepId);
  };

  const handleStep1Continue = () => {
    if (!validation.isStep1Valid) {
      validation.touchAllStep1();
      expandInvalidStep1Accordions();
      return;
    }
    form.setFormError(null);
    setCurrentStep(2);
  };

  const handleRequestCancel = () => {
    if (form.isDirty && !submit.isSaving) {
      setCancelConfirmOpen(true);
      return;
    }
    submit.handleCancel();
  };

  const handleConfirmCancel = () => {
    setCancelConfirmOpen(false);
    if (mode === "create") {
      draft.clearStorageDraft();
    }
    submit.handleCancel();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-background text-foreground font-sans transition-colors duration-200 overflow-y-auto">
      <WizardHeader
        mode={mode}
        initialJob={initialJob}
        currentStep={currentStep}
        steps={steps}
        draftSavedAt={draft.draftSavedAt}
        isSaving={submit.isSaving}
        isDirty={form.isDirty}
        isStep1Valid={validation.isStep1Valid}
        onStepClick={handleStepClick}
        onOpenPreview={() => setIsPreviewModalOpen(true)}
        onSaveJob={submit.handleSaveJob}
      />

      <div className="flex-1 w-full p-4 sm:p-6 space-y-6 pb-28 sm:pb-8">
        {mode === "create" &&
          draft.hasRestoredDraft &&
          !draft.draftBannerDismissed && (
            <WizardDraftBanner
              draftSavedAt={draft.draftSavedAt}
              onDiscard={draft.handleDiscardDraft}
              onDismiss={() => draft.setDraftBannerDismissed(true)}
            />
          )}

        {form.formError && (
          <div className="p-3.5 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-xs font-medium flex items-center gap-2 animate-in fade-in">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{form.formError}</span>
          </div>
        )}

        {currentStep === 1 && (
          <WizardStepDetails
            jobTitle={form.jobTitle}
            setJobTitle={form.setJobTitle}
            department={form.department}
            setDepartment={form.setDepartment}
            location={form.location}
            setLocation={form.setLocation}
            postalCode={form.postalCode}
            setPostalCode={form.setPostalCode}
            employmentType={form.employmentType}
            setEmploymentType={form.setEmploymentType}
            experienceLevel={form.experienceLevel}
            setExperienceLevel={form.setExperienceLevel}
            workplace={form.workplace}
            setWorkplace={form.setWorkplace}
            scheduleOpen={form.scheduleOpen}
            setScheduleOpen={form.setScheduleOpen}
            applicationDeadline={form.applicationDeadline}
            setApplicationDeadline={form.setApplicationDeadline}
            startDate={form.startDate}
            setStartDate={form.setStartDate}
            openings={form.openings}
            setOpenings={form.setOpenings}
            showOpeningsError={validation.showOpeningsError}
            showStartDateError={validation.showStartDateError}
            compensationOpen={form.compensationOpen}
            setCompensationOpen={form.setCompensationOpen}
            payNegotiable={form.payNegotiable}
            setPayNegotiable={form.setPayNegotiable}
            minSalary={form.minSalary}
            setMinSalary={form.setMinSalary}
            maxSalary={form.maxSalary}
            setMaxSalary={form.setMaxSalary}
            currency={form.currency || ""}
            setCurrency={form.setCurrency}
            salaryPer={form.salaryPer || ""}
            setSalaryPer={(val) =>
              form.setSalaryPer(normalizeSalaryPeriod(val))
            }
            description={form.description}
            setDescription={form.setDescription}
            setTouched={validation.setTouched}
            showTitleError={validation.showTitleError}
            showLocationError={validation.showLocationError}
            showEmploymentTypeError={validation.showEmploymentTypeError}
            showExperienceLevelError={validation.showExperienceLevelError}
            showWorkplaceError={validation.showWorkplaceError}
            hasSalaryData={validation.hasSalaryData}
            showCurrencyError={validation.showCurrencyError}
            showSalaryPerError={validation.showSalaryPerError}
            showSalaryLimitError={validation.showSalaryLimitError}
            showSalaryRangeError={validation.showSalaryRangeError}
            showDescriptionError={validation.showDescriptionError}
            isDescriptionValid={validation.isDescriptionValid}
            onContinue={handleStep1Continue}
            onCancel={handleRequestCancel}
          />
        )}

        {currentStep === 2 && (
          <WizardStepForm
            jobTitle={form.jobTitle}
            department={form.department}
            experienceLevel={form.experienceLevel}
            workplace={form.workplace}
            description={form.description}
            phoneSetting={form.phoneSetting}
            setPhoneSetting={form.setPhoneSetting}
            resumeSetting={form.resumeSetting}
            setResumeSetting={form.setResumeSetting}
            coverLetterSetting={form.coverLetterSetting}
            setCoverLetterSetting={form.setCoverLetterSetting}
            screeningQuestions={form.screeningQuestions}
            onAddQuestion={form.handleAddScreeningQuestion}
            onUpdateQuestion={form.handleUpdateScreeningQuestion}
            onBulkAddQuestions={form.handleBulkAddScreeningQuestions}
            onReorderQuestions={form.handleReorderScreeningQuestions}
            onRemoveQuestion={form.handleRemoveQuestion}
            onCancel={handleRequestCancel}
            onBack={() => setCurrentStep(1)}
            onContinue={() => setCurrentStep(3)}
          />
        )}

        {currentStep === 3 && (
          <WizardStepScoring
            mode={mode}
            jobTitle={form.jobTitle}
            department={form.department}
            experienceLevel={form.experienceLevel}
            workplace={form.workplace}
            description={form.description}
            criteria={form.criteria}
            autoScoreApplicants={form.autoScoreApplicants}
            setAutoScoreApplicants={form.setAutoScoreApplicants}
            isAddingCriterion={form.isAddingCriterion}
            setIsAddingCriterion={form.setIsAddingCriterion}
            newCriterionTitle={form.newCriterionTitle}
            setNewCriterionTitle={form.setNewCriterionTitle}
            newCriterionDesc={form.newCriterionDesc}
            setNewCriterionDesc={form.setNewCriterionDesc}
            newCriterionCategory={form.newCriterionCategory}
            setNewCriterionCategory={form.setNewCriterionCategory}
            onUpdateWeight={form.handleUpdateWeight}
            onRemoveCriterion={form.handleRemoveCriterion}
            onClearCriteria={form.handleClearCriteria}
            onReplaceCriteria={form.handleReplaceCriteria}
            onAddCriterion={() =>
              form.handleAddCriterion(t("jobs.wizard.defaultCriterionDesc"))
            }
            onCancel={handleRequestCancel}
            onBack={() => setCurrentStep(2)}
            onSkip={() => setCurrentStep(4)}
            onContinue={() => setCurrentStep(4)}
          />
        )}

        {currentStep === 4 && (
          <WizardStepPublish
            mode={mode}
            initialJob={initialJob}
            publishMode={form.publishMode}
            setPublishMode={form.setPublishMode}
            jobTitle={form.jobTitle}
            location={form.location}
            workplace={(form.workplace as WorkplaceType) || null}
            resumeSetting={form.resumeSetting}
            screeningQuestionsCount={form.screeningQuestions.length}
            isSaving={submit.isSaving}
            isDirty={form.isDirty}
            isStep1Valid={validation.isStep1Valid}
            canDeleteJob={canDeleteJob}
            onOpenDeleteConfirm={() => setDeleteConfirmOpen(true)}
            onCancel={handleRequestCancel}
            onBack={() => setCurrentStep(3)}
            onSaveJob={submit.handleSaveJob}
          />
        )}

        <ConfirmDestructiveModal
          isOpen={cancelConfirmOpen}
          onClose={() => setCancelConfirmOpen(false)}
          onConfirm={handleConfirmCancel}
          variant="warning"
          title={t("jobs.wizard.cancelUnsavedTitle")}
          description={
            mode === "create"
              ? t("jobs.wizard.cancelUnsavedCreateDesc")
              : t("jobs.wizard.cancelUnsavedEditDesc")
          }
          confirmButtonLabel={t("jobs.wizard.confirmLeaveAction")}
          cancelButtonLabel={t("jobs.wizard.continueEditing")}
        />

        <WizardDeleteModal
          isOpen={Boolean(canDeleteJob && deleteConfirmOpen && initialJob)}
          onClose={() => setDeleteConfirmOpen(false)}
          onConfirm={submit.handleDeleteJob}
          jobTitle={initialJob?.title || ""}
          isDeleting={submit.isDeleting}
        />

        <WizardPreviewModal
          isOpen={isPreviewModalOpen}
          onClose={() => setIsPreviewModalOpen(false)}
          previewDevice={previewDevice}
          setPreviewDevice={setPreviewDevice}
          jobTitle={form.jobTitle}
          department={form.department}
          location={form.location}
          postalCode={form.postalCode}
          employmentType={(form.employmentType as JobType) || null}
          workplace={(form.workplace as WorkplaceType) || null}
          experienceLevel={(form.experienceLevel as ExperienceLevel) || null}
          salaryRange={submit.formattedSalaryRange}
          payNegotiable={form.payNegotiable}
          minSalary={form.minSalary}
          maxSalary={form.maxSalary}
          currency={form.currency}
          salaryPer={form.salaryPer}
          applicationDeadline={form.applicationDeadline}
          startDate={form.startDate}
          openings={Number(form.openings) || 1}
          description={form.description}
          phoneSetting={form.phoneSetting}
          resumeSetting={form.resumeSetting}
          coverLetterSetting={form.coverLetterSetting}
          screeningQuestions={form.screeningQuestions}
          orgName={user?.organization?.name}
          orgLogoUrl={user?.organization?.logoUrl}
        />
      </div>

      <WizardMobileFooter
        currentStep={currentStep}
        mode={mode}
        publishMode={form.publishMode}
        isStep1Valid={validation.isStep1Valid}
        isSaving={submit.isSaving}
        isDirty={form.isDirty}
        onCancel={handleRequestCancel}
        onStep1Continue={handleStep1Continue}
        onBackToStep1={() => setCurrentStep(1)}
        onStep2Continue={() => setCurrentStep(3)}
        onBackToStep2={() => setCurrentStep(2)}
        onStep3Skip={() => setCurrentStep(4)}
        onStep3Continue={() => setCurrentStep(4)}
        onBackToStep3={() => setCurrentStep(3)}
        onSaveJob={submit.handleSaveJob}
      />
    </div>
  );
}
