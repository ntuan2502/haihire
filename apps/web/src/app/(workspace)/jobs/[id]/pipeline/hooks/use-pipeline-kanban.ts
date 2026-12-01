"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useJob, useJobApplications } from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import type { ScheduledInterviewInfo } from "@/lib/interviews";
import { usePipelineStages } from "@/lib/stages";
import { toast } from "@/lib/toast";
import type { ApplicationStage, CandidateDocument } from "@/types";
import {
  collectPipelineCandidateDocuments,
  computePipelineStageCounts,
  downloadPipelineCandidateDocument,
  filterAndSortPipelineApplications,
} from "./pipeline-kanban.helpers";
import { usePipelineMutations } from "./use-pipeline-mutations";
import { usePipelineUrlSync } from "./use-pipeline-url-sync";

export function usePipelineKanban(jobId: string) {
  const canEdit = useHasPermission("application:update_stage");
  const { t } = useI18n();

  const { data: job, isLoading: jobLoading } = useJob(jobId);
  const pipelineStages = usePipelineStages();
  const { data: jobApplications = [], isLoading: appsLoading } =
    useJobApplications(jobId);

  const [isMovingStageFlag, setIsMovingStageFlag] = useState(false);
  const urlSync = usePipelineUrlSync({
    jobId,
    jobApplications,
    appsLoading,
    isMovingStage: isMovingStageFlag,
  });

  const [previewDoc, setPreviewDoc] = useState<CandidateDocument | null>(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [editingInterview, setEditingInterview] =
    useState<ScheduledInterviewInfo | null>(null);
  const [isSendEmailOpen, setIsSendEmailOpen] = useState(false);

  const stageCounts = useMemo(
    () => computePipelineStageCounts(jobApplications),
    [jobApplications],
  );

  const currentStageConfig = useMemo(
    () =>
      pipelineStages.find((s) => s.id === urlSync.selectedStage) ||
      pipelineStages[0],
    [pipelineStages, urlSync.selectedStage],
  );

  const filteredCandidates = useMemo(
    () =>
      filterAndSortPipelineApplications(
        jobApplications,
        urlSync.selectedStage,
        urlSync.searchQuery,
        urlSync.sortBy,
      ),
    [
      jobApplications,
      urlSync.selectedStage,
      urlSync.searchQuery,
      urlSync.sortBy,
    ],
  );

  const { reconcileSelection } = urlSync;
  useEffect(() => {
    reconcileSelection(filteredCandidates);
  }, [filteredCandidates, reconcileSelection]);

  const selectedCandidate = useMemo(() => {
    if (filteredCandidates.length === 0) return null;
    return (
      filteredCandidates.find(
        (c) =>
          String(c.id) === String(urlSync.selectedAppId) ||
          String(c.candidateId) === String(urlSync.selectedAppId),
      ) ||
      filteredCandidates[0] ||
      null
    );
  }, [filteredCandidates, urlSync.selectedAppId]);

  const mutations = usePipelineMutations({
    jobId,
    jobApplications,
    selectedCandidate,
    handledTargetAppIdRef: urlSync.handledTargetAppIdRef,
    setSelectedAppId: urlSync.setSelectedAppId,
    setSelectedStage: urlSync.setSelectedStage,
    setMobileDetailOpen: urlSync.setMobileDetailOpen,
    updatePipelineUrl: urlSync.updatePipelineUrl,
  });

  if (isMovingStageFlag !== mutations.isMovingStage) {
    setIsMovingStageFlag(mutations.isMovingStage);
  }

  const handleSelectCandidate = useCallback(
    (candidateId: string) => {
      setIsSendEmailOpen(false);
      urlSync.markHandledAndSelectCandidate(candidateId);
    },
    [urlSync],
  );

  const handleSelectStage = (stage: ApplicationStage) => {
    setIsSendEmailOpen(false);
    urlSync.selectStageWithDefaultCandidate(stage);
  };

  const currentIndex = useMemo(() => {
    if (!selectedCandidate) return -1;
    return filteredCandidates.findIndex(
      (c) => String(c.id) === String(selectedCandidate.id),
    );
  }, [filteredCandidates, selectedCandidate]);

  const handlePrevCandidate = () => {
    if (currentIndex > 0) {
      handleSelectCandidate(filteredCandidates[currentIndex - 1].id);
    }
  };

  const handleNextCandidate = () => {
    if (currentIndex >= 0 && currentIndex < filteredCandidates.length - 1) {
      handleSelectCandidate(filteredCandidates[currentIndex + 1].id);
    }
  };

  const candidateDocuments = useMemo(
    () => collectPipelineCandidateDocuments(selectedCandidate, jobApplications),
    [selectedCandidate, jobApplications],
  );

  const handleDownloadDoc = async (
    url: string,
    filename?: string,
    targetAppId?: string,
  ) => {
    await downloadPipelineCandidateDocument(
      url,
      filename,
      targetAppId || selectedCandidate?.id,
      () => toast.error(t("errors.cannotDownloadDocument")),
      (err) => toast.error(getApiErrorMessage(err, t)),
    );
  };

  const candidateCountText =
    filteredCandidates.length === 0
      ? `${t("common.showing")} 0-0 ${t("common.of")} 0 ${t("nav.candidates").toLowerCase()}`
      : `${t("common.showing")} 1-${filteredCandidates.length} ${t("common.of")} ${filteredCandidates.length} ${t("nav.candidates").toLowerCase()}`;

  return {
    job,
    jobApplications,
    jobLoading,
    appsLoading,
    canEdit,
    pipelineStages,
    selectedStage: urlSync.selectedStage,
    handleSelectStage,
    stageCounts,
    currentStageConfig,
    searchQuery: urlSync.searchQuery,
    setSearchQuery: urlSync.setSearchQuery,
    sortBy: urlSync.sortBy,
    setSortBy: urlSync.setSortBy,
    filteredCandidates,
    selectedAppId: urlSync.selectedAppId,
    handleSelectCandidate,
    selectedCandidate,
    currentIndex,
    handlePrevCandidate,
    handleNextCandidate,
    candidateDocuments,
    previewDoc,
    setPreviewDoc,
    handleDownloadDoc,
    isMovingStage: mutations.isMovingStage,
    handleMoveCandidateStage: mutations.handleMoveCandidateStage,
    handleDropCandidate: mutations.handleDropCandidate,
    pendingRejectCandidate: mutations.pendingRejectCandidate,
    setPendingRejectCandidate: mutations.setPendingRejectCandidate,
    handleConfirmRejectCandidate: mutations.handleConfirmRejectCandidate,
    pendingOfferCandidate: mutations.pendingOfferCandidate,
    setPendingOfferCandidate: mutations.setPendingOfferCandidate,
    handleConfirmOfferCandidate: mutations.handleConfirmOfferCandidate,
    deleteAppModalOpen: mutations.deleteAppModalOpen,
    setDeleteAppModalOpen: mutations.setDeleteAppModalOpen,
    isDeletingApp: mutations.isDeletingApp,
    handleConfirmDeleteCandidate: mutations.handleConfirmDeleteCandidate,
    scheduleModalOpen,
    setScheduleModalOpen,
    editingInterview,
    setEditingInterview,
    handleCancelInterview: mutations.handleCancelInterview,
    isSendEmailOpen,
    setIsSendEmailOpen,
    mobileDetailOpen: urlSync.mobileDetailOpen,
    setMobileDetailOpen: urlSync.setMobileDetailOpen,
    candidateTab: urlSync.candidateTab,
    setCandidateTab: urlSync.setCandidateTab,
    candidateCountText,
  };
}
