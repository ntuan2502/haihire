"use client";

import { useState, useMemo, type Dispatch, type SetStateAction } from "react";
import { SOFT_DELETE_RECOVERY_DAYS } from "@haihire/shared";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { canTransition, getTransitionDisabledReason } from "@/lib/stages";
import { downloadAuthenticatedFile } from "@/lib/api";
import {
  useApplication,
  useApplicationNotes,
  useUpdateStageMutation,
  useDeleteInterviewMutation,
} from "@/hooks/use-queries";
import { parseCandidateDocuments, fixUtf8String } from "@/lib/utils";
import { getJobTypeLabel } from "@/lib/jobs";
import {
  getInterviewsFromApplication,
  type ScheduledInterviewInfo,
} from "@/lib/interviews";
import type { RejectApplicationConfirmPayload } from "@/components/applications/reject-application-modal";
import type { OfferApplicationConfirmPayload } from "@/components/applications/offer-application-modal";
import type {
  Job,
  Application,
  ApplicationStage,
  CandidateDocument,
} from "@/types";

import type { DrawerTabId } from "../types";

interface UseCandidateDrawerProps {
  initialApplications: Application[];
  selectedApp: Application | null;
  setSelectedApp: Dispatch<SetStateAction<Application | null>>;
  jobMap: Map<string, Job>;
  drawerTab?: DrawerTabId;
  onDrawerTabChange?: (tab: DrawerTabId) => void;
}

export function useCandidateDrawer({
  initialApplications,
  selectedApp,
  setSelectedApp,
  jobMap,
  drawerTab: propDrawerTab,
  onDrawerTabChange,
}: UseCandidateDrawerProps) {
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const updateStageMutation = useUpdateStageMutation();
  const deleteInterviewMutation = useDeleteInterviewMutation();

  const [localDrawerTab, setLocalDrawerTab] = useState<string>("overview");
  const drawerTab = propDrawerTab ?? localDrawerTab;
  const setDrawerTab = (tab: string) => {
    if (onDrawerTabChange) {
      onDrawerTabChange(tab as DrawerTabId);
    } else {
      setLocalDrawerTab(tab);
    }
  };

  const [drawerPreviewDoc, setDrawerPreviewDoc] =
    useState<CandidateDocument | null>(null);
  const [pendingRejectApp, setPendingRejectApp] = useState<Application | null>(
    null,
  );
  const [pendingOfferApp, setPendingOfferApp] = useState<Application | null>(
    null,
  );

  // Current selected application hydrated with full detail payload when available
  const listApp = useMemo(() => {
    if (!selectedApp) return null;
    return (
      initialApplications.find((a) => a.id === selectedApp.id) || selectedApp
    );
  }, [selectedApp, initialApplications]);

  const { data: detailedApp } = useApplication(listApp?.id ?? null);

  const currentApp = useMemo(() => {
    if (!listApp) return null;
    if (detailedApp && String(detailedApp.id) === String(listApp.id)) {
      return {
        ...listApp,
        ...detailedApp,
      };
    }
    return listApp;
  }, [listApp, detailedApp]);

  const { data: applicationNotes = [] } = useApplicationNotes(
    currentApp?.id ?? null,
  );

  const allScheduledInterviews = useMemo(() => {
    return getInterviewsFromApplication(currentApp);
  }, [currentApp]);

  const handleCancelInterview = async (
    interviewOrId?: ScheduledInterviewInfo | string,
  ) => {
    if (!currentApp) return;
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
        currentApp.interviews &&
        currentApp.interviews.length > 0 &&
        currentApp.interviews[0]?.id
      ) {
        targetId = currentApp.interviews[0].id;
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

  const executeStageChange = async (
    targetApp: Application,
    newStage: ApplicationStage,
    options?: Partial<
      RejectApplicationConfirmPayload & OfferApplicationConfirmPayload
    >,
  ): Promise<boolean> => {
    try {
      const updated = await updateStageMutation.mutateAsync({
        id: targetApp.id,
        stage: newStage,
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
      setSelectedApp((prev) =>
        prev
          ? {
              ...prev,
              stage: updated?.stage || newStage,
              rejectionReason:
                updated?.rejectionReason ??
                (newStage === "REJECTED"
                  ? options?.rejectionReason || null
                  : null),
            }
          : null,
      );
      toast.success(t("applications.stageUpdateSuccess"));
      return true;
    } catch (err) {
      console.error("Failed to update stage:", err);
      const errorMsg = getApiErrorMessage(err, t);
      toast.error(errorMsg);
      queryClient.invalidateQueries({ queryKey: ["applications"] });
      return false;
    }
  };

  const handleStageChange = async (newStage: ApplicationStage) => {
    if (!currentApp) return;
    if (!canTransition(currentApp.stage, newStage)) {
      const reason = getTransitionDisabledReason(currentApp.stage, newStage, t);
      toast.error(reason);
      return;
    }
    if (newStage === "REJECTED" && currentApp.stage !== "REJECTED") {
      setPendingRejectApp(currentApp);
      return;
    }
    if (newStage === "OFFER" && currentApp.stage !== "OFFER") {
      setPendingOfferApp(currentApp);
      return;
    }
    await executeStageChange(currentApp, newStage);
  };

  const handleConfirmReject = async (
    payload: RejectApplicationConfirmPayload,
  ) => {
    if (!pendingRejectApp) return;
    const ok = await executeStageChange(pendingRejectApp, "REJECTED", payload);
    if (ok) {
      setPendingRejectApp(null);
    }
  };

  const handleConfirmOffer = async (
    payload: OfferApplicationConfirmPayload,
  ) => {
    if (!pendingOfferApp) return;
    const ok = await executeStageChange(pendingOfferApp, "OFFER", payload);
    if (ok) {
      setPendingOfferApp(null);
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

    const activeAppId = targetAppId || selectedApp?.id;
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

  const drawerCandidateDocuments = useMemo(() => {
    if (!currentApp) return [];
    return parseCandidateDocuments({
      id: currentApp.id,
      resumeUrl: currentApp.resumeUrl,
      resumeFileName: currentApp.resumeFileName,
      resumeFileSize: currentApp.resumeFileSize,
      resumeMimeType: currentApp.resumeMimeType,
      createdAt: currentApp.createdAt,
    }).map((doc) => ({ ...doc, sourceApplicationId: currentApp.id }));
  }, [currentApp]);

  const selectedJob = currentApp?.jobId ? jobMap.get(currentApp.jobId) : null;
  const selectedJobTitle = selectedJob
    ? selectedJob.title
    : currentApp?.jobId
      ? `${t("jobs.jobTitle")} #${currentApp.jobId}`
      : t("candidates.role");
  const selectedJobTypeLabel = selectedJob?.type
    ? getJobTypeLabel(selectedJob.type, t)
    : "";

  return {
    currentApp,
    selectedJob,
    drawerTab,
    setDrawerTab,
    handleCancelInterview,
    handleStageChange,
    pendingRejectApp,
    setPendingRejectApp,
    handleConfirmReject,
    pendingOfferApp,
    setPendingOfferApp,
    handleConfirmOffer,
    handleDownloadDoc,
    drawerPreviewDoc,
    setDrawerPreviewDoc,
    allScheduledInterviews,
    drawerCandidateDocuments,
    notesCount: applicationNotes.length,
    selectedJobTitle,
    selectedJobTypeLabel,
    isStageUpdatePending: updateStageMutation.isPending,
  };
}
