"use client";

import { FormModal } from "@/components/shared";
import { type ScheduledInterviewInfo } from "@/lib/interviews";
import { ScheduleInterviewTargetFields } from "./schedule/schedule-interview-target-fields";
import { ScheduleInterviewTimingFields } from "./schedule/schedule-interview-timing-fields";
import { ScheduleInterviewInterviewerFields } from "./schedule/schedule-interview-interviewer-fields";
import { useScheduleInterviewForm } from "./use-schedule-interview-form";
import type { Application, Job, Interview } from "@/types";

export interface ScheduleInterviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobs?: Job[];
  applications?: Application[];
  selectedJobId?: string;
  selectedApplicationId?: string;
  initialDate?: string;
  editingInterview?: ScheduledInterviewInfo | Interview | null;
  onJobChange?: (jobId: string) => void;
  onInterviewScheduled?: (interviewInfo: ScheduledInterviewInfo) => void;
}

export function ScheduleInterviewModal({
  isOpen,
  onClose,
  jobs = [],
  applications = [],
  selectedJobId,
  selectedApplicationId,
  initialDate,
  editingInterview,
  onJobChange,
  onInterviewScheduled,
}: ScheduleInterviewModalProps) {
  const form = useScheduleInterviewForm({
    isOpen,
    onClose,
    applications,
    selectedJobId,
    selectedApplicationId,
    initialDate,
    editingInterview,
    onJobChange,
    onInterviewScheduled,
  });

  const { t } = form;

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={form.handleSaveInterview}
      title={
        editingInterview
          ? t("interviews.editScheduleBtn")
          : t("interviews.modalTitle")
      }
      description={t("interviews.modalSubtitle")}
      size="lg"
      noValidate={true}
      isSubmitting={form.isSaving}
      submitDisabled={
        !form.hasRequiredFields ||
        (Boolean(editingInterview) && !form.isDirty && !form.sendEmailInvite)
      }
      submitLabel={
        editingInterview
          ? t("interviews.updateSchedule")
          : t("interviews.confirmSchedule")
      }
      savingLabel={t("interviews.savingSchedule")}
      cancelLabel={t("common.cancel")}
      error={form.formError}
    >
      <ScheduleInterviewTargetFields
        jobs={jobs}
        modalJobId={form.modalJobId}
        onJobChange={form.handleJobChange}
        modalCandidateId={form.modalCandidateId}
        onCandidateChange={form.handleCandidateChange}
        modalCandidates={form.modalCandidates}
        currentCandidate={form.currentCandidate}
        candidateError={form.fieldErrors.applicationId}
        isSaving={form.isSaving}
        isJobLocked={Boolean(selectedJobId && selectedApplicationId)}
        isCandidateLocked={Boolean(selectedApplicationId)}
      />

      <ScheduleInterviewTimingFields
        interviewDate={form.interviewDate}
        onDateChange={form.handleDateChange}
        interviewTime={form.interviewTime}
        onTimeChange={form.handleTimeChange}
        interviewType={form.interviewType}
        onTypeChange={form.handleTypeChange}
        interviewFormat={form.interviewFormat}
        onFormatChange={form.handleFormatChange}
        linkOrLocation={form.linkOrLocation}
        onLinkOrLocationChange={form.handleLinkOrLocationChange}
        locationMapUrl={form.locationMapUrl}
        onLocationMapUrlChange={form.handleLocationMapUrlChange}
        fieldErrors={form.fieldErrors}
        minDate={form.minDate}
        disabled={form.isSaving}
      />

      <ScheduleInterviewInterviewerFields
        interviewerId={form.interviewerId}
        onInterviewerIdChange={form.handleInterviewerIdChange}
        interviewNotes={form.interviewNotes}
        onNotesChange={form.handleNotesChange}
        members={form.members}
        fieldErrors={form.fieldErrors}
        isEditing={Boolean(editingInterview)}
        sendEmailInvite={form.sendEmailInvite}
        onSendEmailInviteChange={form.handleSendEmailInviteChange}
        canSendEmail={form.canSendEmail}
        canViewEmail={form.canViewEmail}
        selectedTemplateId={form.selectedTemplateId}
        onSelectedTemplateIdChange={form.handleSelectedTemplateIdChange}
        activeTemplates={form.activeTemplates}
        isSaving={form.isSaving}
      />
    </FormModal>
  );
}
