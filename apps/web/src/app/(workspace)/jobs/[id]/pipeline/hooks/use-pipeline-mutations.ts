"use client";

import { useState, type MutableRefObject } from "react";
import { SOFT_DELETE_RECOVERY_DAYS } from "@haihire/shared";
import { useQueryClient } from "@tanstack/react-query";
import type { OfferApplicationConfirmPayload } from "@/components/applications/offer-application-modal";
import type { RejectApplicationConfirmPayload } from "@/components/applications/reject-application-modal";
import { useAuth } from "@/context/auth-context";
import {
  queryKeys,
  useDeleteApplicationMutation,
  useDeleteInterviewMutation,
  useUpdateStageMutation,
} from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import { canTransition, getTransitionDisabledReason } from "@/lib/stages";
import { toast } from "@/lib/toast";
import type { Application, ApplicationStage } from "@/types";

interface UsePipelineMutationsParams {
  jobId: string;
  jobApplications: Application[];
  selectedCandidate: Application | null;
  canEdit: boolean;
  handledTargetAppIdRef: MutableRefObject<string | null>;
  setSelectedAppId: (id: string | null) => void;
  setSelectedStage: (stage: ApplicationStage) => void;
  setMobileDetailOpen: (open: boolean) => void;
  updatePipelineUrl: (
    updates: Record<string, string | null | undefined>,
  ) => void;
}

export function usePipelineMutations({
  jobId,
  jobApplications,
  selectedCandidate,
  canEdit,
  handledTargetAppIdRef,
  setSelectedAppId,
  setSelectedStage,
  setMobileDetailOpen,
  updatePipelineUrl,
}: UsePipelineMutationsParams) {
  const { user } = useAuth();
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const updateStageMutation = useUpdateStageMutation();
  const deleteAppMutation = useDeleteApplicationMutation();
  const deleteInterviewMutation = useDeleteInterviewMutation();

  const [pendingRejectCandidate, setPendingRejectCandidate] =
    useState<Application | null>(null);
  const [pendingOfferCandidate, setPendingOfferCandidate] =
    useState<Application | null>(null);
  const [deleteAppModalOpen, setDeleteAppModalOpen] = useState(false);
  const [isDeletingApp, setIsDeletingApp] = useState(false);

  const executeMoveCandidateStage = async (
    candidate: Application,
    newStage: ApplicationStage,
    options?: Partial<
      RejectApplicationConfirmPayload & OfferApplicationConfirmPayload
    >,
  ): Promise<boolean> => {
    try {
      const updated = await updateStageMutation.mutateAsync({
        id: candidate.id,
        stage: newStage,
        ...(candidate.version !== undefined
          ? { version: candidate.version }
          : {}),
        ...(options?.rejectionReason !== undefined
          ? { rejectionReason: options.rejectionReason }
          : {}),
        ...(options?.sendRejectionEmail !== undefined
          ? { sendRejectionEmail: options.sendRejectionEmail }
          : {}),
        ...(options?.sendOfferEmail !== undefined
          ? { sendOfferEmail: options.sendOfferEmail }
          : {}),
        ...(options?.emailTemplateId
          ? { emailTemplateId: options.emailTemplateId }
          : {}),
      });
      queryClient.setQueriesData<Application[]>(
        { queryKey: queryKeys.applications(jobId, user?.organizationId) },
        (prev) =>
          Array.isArray(prev)
            ? prev.map((item) =>
                String(item.id) === String(candidate.id)
                  ? { ...item, ...(updated ?? {}), stage: newStage }
                  : item,
              )
            : prev,
      );
      handledTargetAppIdRef.current = candidate.id;
      setSelectedAppId(candidate.id);
      setSelectedStage(newStage);
      updatePipelineUrl({
        stage: newStage,
        applicationId: candidate.id,
        candidateId: null,
      });
      toast.success(t("applications.stageUpdateSuccess"));
      return true;
    } catch (err) {
      console.error("Failed to move candidate stage", err);
      toast.error(getApiErrorMessage(err, t));
      queryClient.invalidateQueries({ queryKey: ["applications"] });
      queryClient.invalidateQueries({
        queryKey: queryKeys.applications(jobId, user?.organizationId),
      });
      return false;
    }
  };

  const handleMoveCandidateStage = async (
    newStage: ApplicationStage,
    overrideCandidateId?: string,
  ) => {
    if (!canEdit || updateStageMutation.isPending) return;
    const activeAppId = overrideCandidateId || selectedCandidate?.id;
    const candidate =
      jobApplications.find((a) => a.id === activeAppId) || selectedCandidate;
    if (!candidate) return;

    if (!canTransition(candidate.stage, newStage)) {
      toast.error(getTransitionDisabledReason(candidate.stage, newStage, t));
      return;
    }

    if (newStage === "REJECTED" && candidate.stage !== "REJECTED") {
      setPendingRejectCandidate(candidate);
      return;
    }

    if (newStage === "OFFER" && candidate.stage !== "OFFER") {
      setPendingOfferCandidate(candidate);
      return;
    }

    await executeMoveCandidateStage(candidate, newStage);
  };

  const handleConfirmRejectCandidate = async (
    payload: RejectApplicationConfirmPayload,
  ) => {
    if (!pendingRejectCandidate) return;
    const ok = await executeMoveCandidateStage(
      pendingRejectCandidate,
      "REJECTED",
      payload,
    );
    if (ok) {
      setPendingRejectCandidate(null);
    }
  };

  const handleConfirmOfferCandidate = async (
    payload: OfferApplicationConfirmPayload,
  ) => {
    if (!pendingOfferCandidate) return;
    const ok = await executeMoveCandidateStage(
      pendingOfferCandidate,
      "OFFER",
      payload,
    );
    if (ok) {
      setPendingOfferCandidate(null);
    }
  };

  const handleDropCandidate = (
    candidateId: string,
    fromStage: ApplicationStage,
    toStage: ApplicationStage,
  ) => {
    if (!canEdit || updateStageMutation.isPending) return;
    if (fromStage === toStage) return;
    if (!canTransition(fromStage, toStage)) {
      toast.error(getTransitionDisabledReason(fromStage, toStage, t));
      return;
    }
    handleMoveCandidateStage(toStage, candidateId);
  };

  const handleConfirmDeleteCandidate = async () => {
    if (!selectedCandidate) return;
    try {
      setIsDeletingApp(true);
      await deleteAppMutation.mutateAsync(selectedCandidate.id);
      toast.success(
        t("applications.deleteSuccessToast", {
          days: SOFT_DELETE_RECOVERY_DAYS,
        }),
      );
      setDeleteAppModalOpen(false);
      setSelectedAppId(null);
      setMobileDetailOpen(false);
    } catch (err) {
      console.error("Failed to delete candidate application:", err);
      toast.error(getApiErrorMessage(err, t));
    } finally {
      setIsDeletingApp(false);
    }
  };

  const handleCancelInterview = async (
    interviewOrId?: ScheduledInterviewInfo | string,
  ) => {
    if (!selectedCandidate) return;
    try {
      let targetId: string | undefined;
      if (typeof interviewOrId === "string") {
        targetId = interviewOrId;
      } else if (
        interviewOrId &&
        typeof interviewOrId === "object" &&
        "id" in interviewOrId &&
        typeof interviewOrId.id === "string"
      ) {
        targetId = interviewOrId.id;
      } else if (
        selectedCandidate.interviews &&
        selectedCandidate.interviews.length > 0 &&
        selectedCandidate.interviews[0]?.id
      ) {
        targetId = selectedCandidate.interviews[0].id;
      }

      if (targetId && typeof targetId === "string") {
        await deleteInterviewMutation.mutateAsync(targetId);
        toast.success(
          t("interviews.deleteSuccessToast", {
            days: SOFT_DELETE_RECOVERY_DAYS,
          }),
        );
      }
    } catch (err) {
      console.error("Failed to cancel interview:", err);
      toast.error(getApiErrorMessage(err, t));
      throw err;
    }
  };

  return {
    isMovingStage: updateStageMutation.isPending,
    handleMoveCandidateStage,
    handleDropCandidate,
    pendingRejectCandidate,
    setPendingRejectCandidate,
    handleConfirmRejectCandidate,
    pendingOfferCandidate,
    setPendingOfferCandidate,
    handleConfirmOfferCandidate,
    deleteAppModalOpen,
    setDeleteAppModalOpen,
    isDeletingApp,
    handleConfirmDeleteCandidate,
    handleCancelInterview,
  };
}
