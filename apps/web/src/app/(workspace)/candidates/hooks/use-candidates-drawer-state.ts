"use client";

import { useState, useMemo, useCallback } from "react";
import { SOFT_DELETE_RECOVERY_DAYS } from "@haihire/shared";
import { useCandidate, useDeleteCandidateMutation } from "@/hooks/use-queries";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers";
import { toast } from "@/lib/toast";
import { getApiErrorMessage } from "@/lib/api-error";
import type { CandidateItem } from "@/lib/utils";
import type { Application } from "@/types";
import { toCandidateItem } from "./use-candidates-filter-sort";

export interface UseCandidatesDrawerStateOptions {
  candidateRows?: CandidateItem[];
  selectedCandidateId?: string | null;
  onSelectedCandidateIdChange?: (candidateId: string | null) => void;
}

export function useCandidatesDrawerState(
  options?: UseCandidatesDrawerStateOptions,
) {
  const { t } = useI18n();
  const { localization } = useLocalization();
  const candidateRows = options?.candidateRows;
  const propSelectedCandidateId = options?.selectedCandidateId;
  const onSelectedCandidateIdChange = options?.onSelectedCandidateIdChange;

  // Slide-over candidate profile drawer state (URL-controlled when props passed)
  const [localSelectedCandidate, setLocalSelectedCandidate] =
    useState<CandidateItem | null>(null);
  const effectiveCandidateId =
    propSelectedCandidateId !== undefined
      ? propSelectedCandidateId
      : (localSelectedCandidate?.id ?? null);
  const { data: selectedCandidateFull } = useCandidate(effectiveCandidateId);

  const selectedCandidate = useMemo<CandidateItem | null>(() => {
    if (propSelectedCandidateId !== undefined) {
      if (!propSelectedCandidateId) return null;
      const inRows = candidateRows?.find(
        (c) => String(c.id) === String(propSelectedCandidateId),
      );
      if (inRows) return inRows;
      if (
        selectedCandidateFull &&
        String(selectedCandidateFull.id) === String(propSelectedCandidateId)
      ) {
        return toCandidateItem(selectedCandidateFull, localization);
      }
      return null;
    }
    return localSelectedCandidate;
  }, [
    propSelectedCandidateId,
    candidateRows,
    selectedCandidateFull,
    localization,
    localSelectedCandidate,
  ]);

  const setSelectedCandidate = useCallback(
    (next: CandidateItem | null) => {
      if (onSelectedCandidateIdChange) {
        onSelectedCandidateIdChange(next ? next.id : null);
      } else {
        setLocalSelectedCandidate(next);
      }
    },
    [onSelectedCandidateIdChange],
  );

  // Sub-modal states
  const [applyToJobModalCandidate, setApplyToJobModalCandidate] =
    useState<CandidateItem | null>(null);

  // Candidate deletion state and mutation
  const deleteCandidateMutation = useDeleteCandidateMutation();
  const [candidateToDelete, setCandidateToDelete] =
    useState<CandidateItem | null>(null);

  // Filter drawer open state
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const handleConfirmDeleteCandidate = async () => {
    if (!candidateToDelete) return;
    try {
      await deleteCandidateMutation.mutateAsync(candidateToDelete.id);
      toast.success(
        t("candidates.deleteSuccessToast", {
          days: SOFT_DELETE_RECOVERY_DAYS,
        }),
      );
      if (
        effectiveCandidateId &&
        String(effectiveCandidateId) === String(candidateToDelete.id)
      ) {
        setSelectedCandidate(null);
      }
      setCandidateToDelete(null);
    } catch (err) {
      console.error("Failed to delete candidate:", err);
      toast.error(getApiErrorMessage(err, t));
    }
  };

  const selectedCandidateApps = useMemo(() => {
    if (!selectedCandidate) return [];
    return (selectedCandidateFull?.applications ||
      selectedCandidate.candidate?.applications ||
      []) as Application[];
  }, [selectedCandidate, selectedCandidateFull]);

  return {
    selectedCandidate,
    setSelectedCandidate,
    selectedCandidateFull,
    applyToJobModalCandidate,
    setApplyToJobModalCandidate,
    candidateToDelete,
    setCandidateToDelete,
    deleteCandidateMutation,
    handleConfirmDeleteCandidate,
    isFilterOpen,
    setIsFilterOpen,
    selectedCandidateApps,
  };
}
