"use client";

import { useState, useMemo, useRef, useEffect, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useFormErrors } from "@/hooks/use-form-errors";
import { useFlowTemplateSelection } from "@/components/email/flow-template-selector";
import {
  useCreateInterviewMutation,
  useUpdateInterviewMutation,
  useOrgInterviewers,
} from "@/hooks/use-queries";
import { useHasPermission } from "@/hooks/use-has-permission";
import {
  INTERVIEW_LOCATION_MAX_LENGTH,
  INTERVIEW_NOTES_MAX_LENGTH,
  INTERVIEW_ROUND_MAX,
  INTERVIEW_ROUND_MIN,
  combineDateTimeInTimezone,
  extractDateTimeInTimezone,
  formatNumberWithSeparators,
  isStageEligibleForInterview,
} from "@haihire/shared";
import { resolveEffectiveTimezone } from "@/lib/utils";
import {
  type ScheduledInterviewInfo,
  normalizeInterviewType,
} from "@/lib/interviews";
import { toast } from "@/lib/toast";
import { useLocalization } from "@/components/providers";
import { useI18n } from "@/i18n";
import type {
  Application,
  Interview,
  InterviewType,
  InterviewFormat,
} from "@/types";

export type ScheduleInterviewField =
  | "applicationId"
  | "interviewDate"
  | "interviewTime"
  | "type"
  | "format"
  | "linkOrLocation"
  | "locationMapUrl"
  | "interviewerId"
  | "notes";

const SCHEDULE_FIELD_ORDER: readonly ScheduleInterviewField[] = [
  "applicationId",
  "interviewDate",
  "interviewTime",
  "type",
  "format",
  "linkOrLocation",
  "locationMapUrl",
  "interviewerId",
  "notes",
];

const SCHEDULE_FIELD_IDS: Record<ScheduleInterviewField, string> = {
  applicationId: "schedule-interview-candidate-trigger",
  interviewDate: "schedule-interview-date",
  interviewTime: "schedule-interview-time",
  type: "schedule-interview-type-trigger",
  format: "schedule-interview-format-trigger",
  linkOrLocation: "schedule-interview-location",
  locationMapUrl: "schedule-interview-map-url",
  interviewerId: "primary-interviewer-trigger",
  notes: "schedule-interview-notes",
};

interface UseScheduleInterviewFormParams {
  isOpen: boolean;
  onClose: () => void;
  applications: Application[];
  selectedJobId?: string;
  selectedApplicationId?: string;
  initialDate?: string;
  editingInterview?: ScheduledInterviewInfo | Interview | null;
  onJobChange?: (jobId: string) => void;
  onInterviewScheduled?: (interviewInfo: ScheduledInterviewInfo) => void;
}

export function useScheduleInterviewForm({
  isOpen,
  onClose,
  applications,
  selectedJobId,
  selectedApplicationId,
  initialDate,
  editingInterview,
  onJobChange,
  onInterviewScheduled,
}: UseScheduleInterviewFormParams) {
  const { t, locale } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const effectiveTimezone = resolveEffectiveTimezone(
    localization.timezone,
    isConfigured,
  );
  const queryClient = useQueryClient();
  const canCreateInterviews = useHasPermission("interview:create");
  const canUpdateInterviews = useHasPermission("interview:update");
  const canSendEmail = useHasPermission("email:send");
  const { data: members = [] } = useOrgInterviewers({
    enabled: isOpen && (canCreateInterviews || canUpdateInterviews),
  });
  const createInterviewMutation = useCreateInterviewMutation();
  const updateInterviewMutation = useUpdateInterviewMutation();

  const [modalJobId, setModalJobId] = useState<string>("");
  const [modalCandidateId, setModalCandidateId] = useState<string>("");
  const [interviewDate, setInterviewDate] = useState<string>("");
  const [interviewTime, setInterviewTime] = useState<string>("");
  const [interviewType, setInterviewType] = useState<InterviewType | "">("");
  const [interviewFormat, setInterviewFormat] = useState<InterviewFormat | "">(
    "",
  );
  const [linkOrLocation, setLinkOrLocation] = useState<string>("");
  const [locationMapUrl, setLocationMapUrl] = useState<string>("");
  const [interviewerId, setInterviewerId] = useState<string>("");
  const [interviewNotes, setInterviewNotes] = useState<string>("");
  const [sendEmailInvite, setSendEmailInvite] = useState<boolean>(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");

  const {
    fieldErrors,
    setFieldErrors,
    formError,
    setFormError,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
    applyApiError,
  } = useFormErrors<ScheduleInterviewField>({
    order: SCHEDULE_FIELD_ORDER,
    idMap: SCHEDULE_FIELD_IDS,
  });

  const hasTouchedEmailRef = useRef(false);
  const hasTouchedTemplateRef = useRef(false);
  const hasTouchedScheduleRef = useRef(false);
  const initializedSessionRef = useRef<string | null>(null);
  const initializedTimezoneRef = useRef<string | null>(null);

  const {
    canViewEmail,
    activeTemplates,
    matchedFlow,
    defaultSendEnabled,
    defaultTemplateId,
  } = useFlowTemplateSelection("INTERVIEW_SCHEDULED", isOpen && canSendEmail);

  const todayInOrgTz = extractDateTimeInTimezone(
    new Date().toISOString(),
    effectiveTimezone,
  ).date;
  const isCandidateLocked = Boolean(selectedApplicationId);

  const modalCandidates = useMemo(() => {
    if (!modalJobId) {
      if (isCandidateLocked || editingInterview?.applicationId) {
        const targetAppId =
          selectedApplicationId || editingInterview?.applicationId;
        return applications.filter((app) => app.id === targetAppId);
      }
      return [];
    }
    return applications.filter((app) => {
      if (String(app.jobId) !== String(modalJobId)) return false;
      if (!editingInterview && !isCandidateLocked) {
        return isStageEligibleForInterview(app.stage);
      }
      return true;
    });
  }, [
    applications,
    modalJobId,
    isCandidateLocked,
    editingInterview,
    selectedApplicationId,
  ]);

  const currentCandidate = useMemo(() => {
    return applications.find((a) => a.id === modalCandidateId);
  }, [applications, modalCandidateId]);

  // Sync invitation email defaults from configured INTERVIEW_SCHEDULED flow
  useEffect(() => {
    if (!isOpen) {
      hasTouchedEmailRef.current = false;
      hasTouchedTemplateRef.current = false;
      setSendEmailInvite(false);
      setSelectedTemplateId("");
      return;
    }
    if (editingInterview) {
      if (!hasTouchedEmailRef.current) {
        setSendEmailInvite(false);
      }
      if (!hasTouchedTemplateRef.current) {
        setSelectedTemplateId(defaultTemplateId);
      }
      return;
    }
    if (!canSendEmail || (!canViewEmail && !hasTouchedEmailRef.current)) {
      setSendEmailInvite(false);
    } else if (matchedFlow !== undefined && !hasTouchedEmailRef.current) {
      setSendEmailInvite(defaultSendEnabled);
    }
    if (!hasTouchedTemplateRef.current) {
      setSelectedTemplateId(defaultTemplateId);
    }
  }, [
    isOpen,
    editingInterview,
    canSendEmail,
    canViewEmail,
    matchedFlow,
    defaultSendEnabled,
    defaultTemplateId,
  ]);

  // Sync state once per modal open session (ignore background SSE application refetches)
  useEffect(() => {
    if (!isOpen) {
      initializedSessionRef.current = null;
      initializedTimezoneRef.current = null;
      hasTouchedScheduleRef.current = false;
      return;
    }

    const sessionKey = `${selectedJobId ?? ""}:${selectedApplicationId ?? ""}:${editingInterview?.id ?? ""}:${initialDate ?? ""}`;

    let candidateToUse: Application | undefined;
    if (selectedApplicationId) {
      candidateToUse = applications.find((a) => a.id === selectedApplicationId);
    } else if (editingInterview?.applicationId) {
      candidateToUse = applications.find(
        (a) => a.id === editingInterview.applicationId,
      );
    }

    if (initializedSessionRef.current === sessionKey) {
      if (candidateToUse?.jobId) {
        setModalJobId((prev) => prev || candidateToUse.jobId);
      }
      if (
        editingInterview &&
        initializedTimezoneRef.current !== effectiveTimezone &&
        !hasTouchedScheduleRef.current
      ) {
        const { date, time } = extractDateTimeInTimezone(
          editingInterview.scheduledAt,
          effectiveTimezone,
        );
        setInterviewDate(date);
        setInterviewTime(time);
        initializedTimezoneRef.current = effectiveTimezone;
      }
      return;
    }
    initializedSessionRef.current = sessionKey;
    initializedTimezoneRef.current = effectiveTimezone;

    clearAllErrors();

    if (editingInterview) {
      const initialJobId = selectedJobId || candidateToUse?.jobId || "";
      const { date, time } = extractDateTimeInTimezone(
        editingInterview.scheduledAt,
        effectiveTimezone,
      );
      setModalJobId(initialJobId);
      setModalCandidateId(
        editingInterview.applicationId || selectedApplicationId || "",
      );
      setInterviewDate(date);
      setInterviewTime(time);
      setInterviewType(normalizeInterviewType(editingInterview.type));
      setInterviewFormat(
        (editingInterview.format as InterviewFormat) || "MEET",
      );
      setLinkOrLocation(editingInterview.linkOrLocation || "");
      setLocationMapUrl(editingInterview.locationMapUrl || "");
      setInterviewerId(editingInterview.interviewerId || "");
      setInterviewNotes(editingInterview.notes || "");
    } else {
      const initialJobId = selectedJobId || candidateToUse?.jobId || "";
      setModalJobId(initialJobId);
      setModalCandidateId(selectedApplicationId || "");
      setInterviewDate(initialDate || "");
      setInterviewTime("");
      setInterviewType("");
      setInterviewFormat("");
      setLinkOrLocation("");
      setLocationMapUrl("");
      setInterviewerId("");
      setInterviewNotes("");
    }
  }, [
    isOpen,
    selectedJobId,
    selectedApplicationId,
    initialDate,
    editingInterview,
    applications,
    effectiveTimezone,
    clearAllErrors,
  ]);

  const handleSaveInterview = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const validationErrors: Partial<Record<ScheduleInterviewField, string>> =
      {};

    if (!modalCandidateId) {
      validationErrors.applicationId = t("interviews.errors.selectCandidate");
    }
    if (!interviewDate) {
      validationErrors.interviewDate = t("interviews.errors.selectDate");
    }
    if (!interviewTime) {
      validationErrors.interviewTime = t("interviews.errors.selectTime");
    }
    if (!interviewType) {
      validationErrors.type = t("interviews.errors.selectType");
    }
    if (!interviewFormat) {
      validationErrors.format = t("interviews.errors.selectFormat");
    }
    if (linkOrLocation.trim().length > INTERVIEW_LOCATION_MAX_LENGTH) {
      validationErrors.linkOrLocation = t("validation.maxLength", {
        max: formatNumberWithSeparators(INTERVIEW_LOCATION_MAX_LENGTH, {
          locale,
        }),
      });
    }
    const trimmedMapUrl =
      interviewFormat === "OFFICE" ? locationMapUrl.trim() : "";
    if (trimmedMapUrl) {
      if (trimmedMapUrl.length > INTERVIEW_LOCATION_MAX_LENGTH) {
        validationErrors.locationMapUrl = t("validation.maxLength", {
          max: formatNumberWithSeparators(INTERVIEW_LOCATION_MAX_LENGTH, {
            locale,
          }),
        });
      } else if (!/^https?:\/\//i.test(trimmedMapUrl)) {
        validationErrors.locationMapUrl = t("interviews.errors.invalidMapUrl");
      }
    }
    const interviewer = members.find((member) => member.id === interviewerId);
    if (!interviewer) {
      validationErrors.interviewerId = t("interviews.errors.enterInterviewer");
    }
    if (interviewNotes.trim().length > INTERVIEW_NOTES_MAX_LENGTH) {
      validationErrors.notes = t("validation.maxLength", {
        max: formatNumberWithSeparators(INTERVIEW_NOTES_MAX_LENGTH, { locale }),
      });
    }

    const editInitialSchedule = editingInterview
      ? extractDateTimeInTimezone(
          editingInterview.scheduledAt,
          effectiveTimezone,
        )
      : null;
    const isScheduleDateTimeChanged =
      !editingInterview ||
      !editInitialSchedule ||
      interviewDate !== editInitialSchedule.date ||
      interviewTime !== editInitialSchedule.time;

    let scheduledAtCandidate: string | null = null;
    if (!validationErrors.interviewDate && !validationErrors.interviewTime) {
      scheduledAtCandidate = combineDateTimeInTimezone(
        interviewDate,
        interviewTime,
        effectiveTimezone,
      );
      if (
        isScheduleDateTimeChanged &&
        Date.parse(scheduledAtCandidate) <= Date.now()
      ) {
        const pastMsg = t("interviews.errors.pastDateTime");
        if (interviewDate < todayInOrgTz) {
          validationErrors.interviewDate = pastMsg;
        } else {
          validationErrors.interviewTime = pastMsg;
        }
      }
    }

    if (applyValidationErrors(validationErrors)) {
      return;
    }

    const candidate = applications.find((a) => a.id === modalCandidateId);
    if (!candidate) {
      applyValidationErrors({
        applicationId: t("interviews.errors.candidateNotFound"),
      });
      return;
    }
    const selectedInterviewer = interviewer!;

    try {
      const scheduledAt =
        scheduledAtCandidate ??
        combineDateTimeInTimezone(
          interviewDate,
          interviewTime,
          effectiveTimezone,
        );

      const normalizedMapUrl =
        interviewFormat === "OFFICE" ? locationMapUrl.trim() : "";

      const interviewInfo: ScheduledInterviewInfo = {
        id: editingInterview?.id,
        applicationId: candidate.id,
        scheduledAt,
        type: interviewType as InterviewType,
        format: interviewFormat as InterviewFormat,
        linkOrLocation: linkOrLocation.trim(),
        locationMapUrl: normalizedMapUrl || null,
        interviewer: selectedInterviewer.name,
        interviewerId,
        notes: interviewNotes.trim(),
      };

      if (editingInterview?.id) {
        await updateInterviewMutation.mutateAsync({
          id: editingInterview.id,
          data: {
            scheduledAt,
            type: interviewType as InterviewType,
            format: (interviewFormat as InterviewFormat) || "MEET",
            linkOrLocation: linkOrLocation.trim(),
            locationMapUrl: normalizedMapUrl || null,
            interviewerId,
            notes: interviewNotes.trim(),
            ...(canSendEmail && sendEmailInvite
              ? {
                  sendInvitationEmail: true,
                  ...(canViewEmail && selectedTemplateId
                    ? { templateId: selectedTemplateId }
                    : {}),
                }
              : { sendInvitationEmail: false }),
          },
        });
        toast.success(t("interviews.updateSuccessToast"));
      } else {
        await createInterviewMutation.mutateAsync({
          applicationId: candidate.id,
          scheduledAt,
          type: interviewType as InterviewType,
          format: (interviewFormat as InterviewFormat) || "MEET",
          linkOrLocation: linkOrLocation.trim(),
          ...(normalizedMapUrl ? { locationMapUrl: normalizedMapUrl } : {}),
          interviewerId,
          notes: interviewNotes.trim() || undefined,
          round: Math.min(
            INTERVIEW_ROUND_MAX,
            Math.max(
              INTERVIEW_ROUND_MIN,
              (candidate.interviews?.length || 0) + 1,
            ),
          ),
          sendInvitationEmail: canSendEmail ? sendEmailInvite : false,
          ...(canSendEmail &&
          sendEmailInvite &&
          canViewEmail &&
          selectedTemplateId
            ? { templateId: selectedTemplateId }
            : {}),
        });
        toast.success(t("interviews.scheduleSuccessToast"));
      }

      onInterviewScheduled?.(interviewInfo);
      onClose();
    } catch (err) {
      console.error("Schedule interview failed:", err);
      applyApiError(err, {
        fieldMap: {
          applicationId: "applicationId",
          scheduledAt: "interviewDate",
          interviewDate: "interviewDate",
          interviewTime: "interviewTime",
          type: "type",
          format: "format",
          linkOrLocation: "linkOrLocation",
          locationMapUrl: "locationMapUrl",
          interviewerId: "interviewerId",
          notes: "notes",
        },
        codeToField: {
          INTERVIEW_APP_NOT_FOUND: "applicationId",
        },
        t,
      });
      queryClient.invalidateQueries({ queryKey: ["interviews"] });
      queryClient.invalidateQueries({ queryKey: ["applications"] });
    }
  };

  const isSaving =
    createInterviewMutation.isPending || updateInterviewMutation.isPending;
  const hasRequiredFields = Boolean(
    modalCandidateId &&
    interviewDate &&
    interviewTime &&
    interviewType &&
    interviewFormat &&
    interviewerId,
  );
  const initialSchedule = editingInterview
    ? extractDateTimeInTimezone(editingInterview.scheduledAt, effectiveTimezone)
    : null;
  const initialMapUrl = editingInterview?.locationMapUrl?.trim() || "";
  const currentMapUrl =
    interviewFormat === "OFFICE" ? locationMapUrl.trim() : "";
  const isDirty = !editingInterview
    ? true
    : Boolean(
        (initialSchedule &&
          (interviewDate !== initialSchedule.date ||
            interviewTime !== initialSchedule.time)) ||
        interviewType !== normalizeInterviewType(editingInterview.type) ||
        interviewFormat !==
          ((editingInterview.format as InterviewFormat) || "MEET") ||
        linkOrLocation.trim() !==
          (editingInterview.linkOrLocation || "").trim() ||
        currentMapUrl !== initialMapUrl ||
        interviewerId !== (editingInterview.interviewerId || "") ||
        interviewNotes.trim() !== (editingInterview.notes || "").trim(),
      );

  const minDate =
    editingInterview &&
    initialSchedule &&
    initialSchedule.date &&
    initialSchedule.date < todayInOrgTz
      ? undefined
      : todayInOrgTz;

  return {
    t,
    members,
    minDate,
    modalJobId,
    modalCandidateId,
    modalCandidates,
    currentCandidate,
    interviewDate,
    interviewTime,
    interviewType,
    interviewFormat,
    linkOrLocation,
    locationMapUrl,
    interviewerId,
    interviewNotes,
    sendEmailInvite,
    canSendEmail,
    canViewEmail,
    selectedTemplateId,
    activeTemplates,
    fieldErrors,
    formError,
    isSaving,
    hasRequiredFields,
    isDirty,
    handleJobChange: (newJobId: string) => {
      setModalJobId(newJobId);
      setModalCandidateId("");
      clearFieldError("applicationId");
      onJobChange?.(newJobId);
    },
    handleCandidateChange: (candId: string) => {
      setModalCandidateId(candId);
      clearFieldError("applicationId");
    },
    handleDateChange: (val: string) => {
      hasTouchedScheduleRef.current = true;
      setInterviewDate(val);
      clearFieldError("interviewDate");
    },
    handleTimeChange: (val: string) => {
      hasTouchedScheduleRef.current = true;
      setInterviewTime(val);
      clearFieldError("interviewTime");
    },
    handleTypeChange: (val: InterviewType | "") => {
      setInterviewType(val);
      clearFieldError("type");
    },
    handleFormatChange: (val: InterviewFormat | "") => {
      setInterviewFormat(val);
      clearFieldError("format");
    },
    handleLinkOrLocationChange: (val: string) => {
      setLinkOrLocation(val);
      clearFieldError("linkOrLocation");
    },
    handleLocationMapUrlChange: (val: string) => {
      setLocationMapUrl(val);
      clearFieldError("locationMapUrl");
    },
    handleInterviewerIdChange: (val: string) => {
      setInterviewerId(val);
      clearFieldError("interviewerId");
    },
    handleNotesChange: (val: string) => {
      setInterviewNotes(val);
      clearFieldError("notes");
    },
    handleSendEmailInviteChange: (val: boolean) => {
      hasTouchedEmailRef.current = true;
      setSendEmailInvite(val);
    },
    handleSelectedTemplateIdChange: (val: string) => {
      hasTouchedTemplateRef.current = true;
      setSelectedTemplateId(val);
    },
    handleSaveInterview,
  };
}
