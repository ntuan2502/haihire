import { useState } from "react";
import { SOFT_DELETE_RECOVERY_DAYS } from "@haihire/shared";
import type { RejectApplicationConfirmPayload } from "@/components/applications/reject-application-modal";
import type { OfferApplicationConfirmPayload } from "@/components/applications/offer-application-modal";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { canTransition, getTransitionDisabledReason } from "@/lib/stages";
import { downloadAuthenticatedFile } from "@/lib/api";
import { fixUtf8String } from "@/lib/utils";
import {
  useUpdateStageMutation,
  useDeleteApplicationMutation,
  useDeleteInterviewMutation,
  queryKeys,
} from "@/hooks/use-queries";
import type { Application, ApplicationStage } from "@/types";
import type { ScheduledInterviewInfo } from "@/lib/interviews";

interface UseApplicationStageActionsProps {
  app: Application | null | undefined;
  appIdStr?: string;
  setIsDeleteModalOpen: (open: boolean) => void;
}

export function useApplicationStageActions({
  app,
  appIdStr,
  setIsDeleteModalOpen,
}: UseApplicationStageActionsProps) {
  const router = useRouter();
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const [isDeleting, setIsDeleting] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [isOfferModalOpen, setIsOfferModalOpen] = useState(false);

  const updateStageMutation = useUpdateStageMutation();
  const deleteAppMutation = useDeleteApplicationMutation();
  const deleteInterviewMutation = useDeleteInterviewMutation();

  const handleStageChange = async (newStage: ApplicationStage) => {
    if (!app) return;
    if (!canTransition(app.stage, newStage)) {
      const reason = getTransitionDisabledReason(app.stage, newStage, t);
      toast.error(reason);
      return;
    }
    if (newStage === "REJECTED" && app.stage !== "REJECTED") {
      setIsRejectModalOpen(true);
      return;
    }
    if (newStage === "OFFER" && app.stage !== "OFFER") {
      setIsOfferModalOpen(true);
      return;
    }
    try {
      await updateStageMutation.mutateAsync({
        id: app.id,
        stage: newStage,
      });
      toast.success(t("applications.stageUpdateSuccess"));
    } catch (err) {
      console.error("Failed to update stage:", err);
      const errorMsg = getApiErrorMessage(err, t);
      toast.error(errorMsg);
      queryClient.invalidateQueries({ queryKey: ["applications"] });
      queryClient.invalidateQueries({
        queryKey: queryKeys.application(appIdStr),
      });
    }
  };

  const handleConfirmReject = async (
    payload: RejectApplicationConfirmPayload,
  ) => {
    if (!app) return;
    try {
      await updateStageMutation.mutateAsync({
        id: app.id,
        stage: "REJECTED",
        rejectionReason: payload.rejectionReason,
        sendRejectionEmail: payload.sendRejectionEmail,
        ...(payload.emailTemplateId
          ? { emailTemplateId: payload.emailTemplateId }
          : {}),
      });
      toast.success(t("applications.stageUpdateSuccess"));
      setIsRejectModalOpen(false);
    } catch (err) {
      console.error("Failed to reject application:", err);
      toast.error(getApiErrorMessage(err, t));
      queryClient.invalidateQueries({ queryKey: ["applications"] });
      queryClient.invalidateQueries({
        queryKey: queryKeys.application(appIdStr),
      });
    }
  };

  const handleConfirmOffer = async (
    payload: OfferApplicationConfirmPayload,
  ) => {
    if (!app) return;
    try {
      await updateStageMutation.mutateAsync({
        id: app.id,
        stage: "OFFER",
        sendOfferEmail: payload.sendOfferEmail,
        ...(payload.emailTemplateId
          ? { emailTemplateId: payload.emailTemplateId }
          : {}),
      });
      toast.success(t("applications.stageUpdateSuccess"));
      setIsOfferModalOpen(false);
    } catch (err) {
      console.error("Failed to move application to offer:", err);
      toast.error(getApiErrorMessage(err, t));
      queryClient.invalidateQueries({ queryKey: ["applications"] });
      queryClient.invalidateQueries({
        queryKey: queryKeys.application(appIdStr),
      });
    }
  };

  const handleCancelInterview = async (
    interviewOrId?: ScheduledInterviewInfo | string,
  ) => {
    if (!app) return;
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
        app.interviews &&
        app.interviews.length > 0 &&
        app.interviews[0]?.id
      ) {
        targetId = app.interviews[0].id;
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

  const handleConfirmDelete = async () => {
    if (!app) return;
    try {
      setIsDeleting(true);
      await deleteAppMutation.mutateAsync(app.id);
      toast.success(
        t("applications.deleteSuccessToast", {
          days: SOFT_DELETE_RECOVERY_DAYS,
        }),
      );
      setIsDeleteModalOpen(false);
      router.push("/applications");
    } catch (err) {
      console.error("Failed to delete application:", err);
      toast.error(getApiErrorMessage(err, t));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownloadDoc = async (
    url: string,
    filename?: string,
    targetAppId?: string,
  ) => {
    const rawFileName = filename || "document.pdf";
    const downloadFileName = fixUtf8String(rawFileName);
    const queryParams = new URLSearchParams();
    if (url) queryParams.set("url", url);
    if (downloadFileName) queryParams.set("name", downloadFileName);
    const queryString = queryParams.toString()
      ? `?${queryParams.toString()}`
      : "";

    const activeAppId = targetAppId || app?.id;
    if (!activeAppId) {
      toast.error(t("errors.cannotDownloadDocument"));
      return;
    }
    const downloadPath = `/applications/${activeAppId}/documents/download${queryString}`;

    try {
      await downloadAuthenticatedFile(downloadPath, downloadFileName);
    } catch (err) {
      toast.error(getApiErrorMessage(err, t));
    }
  };

  return {
    isDeleting,
    isUpdatingStage: updateStageMutation.isPending,
    isRejectModalOpen,
    setIsRejectModalOpen,
    isOfferModalOpen,
    setIsOfferModalOpen,
    handleStageChange,
    handleConfirmReject,
    handleConfirmOffer,
    handleCancelInterview,
    handleConfirmDelete,
    handleDownloadDoc,
  };
}
