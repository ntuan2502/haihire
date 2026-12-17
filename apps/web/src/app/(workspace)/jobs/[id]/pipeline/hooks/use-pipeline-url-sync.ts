"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { APPLICATION_DETAIL_TABS } from "@/components/applications/detail/application-detail-tabs";
import { PIPELINE_STAGES } from "@/lib/stages";
import type { Application, ApplicationStage } from "@/types";
import { filterAndSortPipelineApplications } from "./pipeline-kanban.helpers";

export const VALID_SORT_BY = ["score", "newest", "oldest", "name"] as const;
export type PipelineSortBy = (typeof VALID_SORT_BY)[number];

export function parseSortByParam(value: string | null): PipelineSortBy {
  return VALID_SORT_BY.includes(value as PipelineSortBy)
    ? (value as PipelineSortBy)
    : "newest";
}

export function parseCandidateTabParam(value: string | null): string {
  return value && (APPLICATION_DETAIL_TABS as readonly string[]).includes(value)
    ? value
    : "overview";
}

interface UsePipelineUrlSyncParams {
  jobId: string;
  jobApplications: Application[];
  appsLoading: boolean;
}

export function usePipelineUrlSync({
  jobId,
  jobApplications,
  appsLoading,
}: UsePipelineUrlSyncParams) {
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();

  const handledTargetAppIdRef = useRef<string | null>(null);
  const hasAutoSelectedStageRef = useRef<boolean>(false);
  const lastSyncedSearchRef = useRef<string>(searchParamsString);
  const selfWrittenSearchesRef = useRef<Set<string>>(new Set());
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = null;
      }
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
        searchDebounceRef.current = null;
      }
    };
  }, []);

  const updatePipelineUrl = useCallback(
    (updates: Record<string, string | null | undefined>) => {
      if (typeof window === "undefined") return;
      const newParams = new URLSearchParams(window.location.search);
      for (const [key, val] of Object.entries(updates)) {
        if (val === null || val === undefined || val === "") {
          newParams.delete(key);
        } else {
          newParams.set(key, val);
        }
      }
      const queryString = newParams.toString();
      lastSyncedSearchRef.current = queryString;
      const nextUrl = queryString
        ? `/jobs/${jobId}/pipeline?${queryString}`
        : `/jobs/${jobId}/pipeline`;
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl === currentUrl) return;
      selfWrittenSearchesRef.current.add(queryString);
      window.history.replaceState(null, "", nextUrl);
    },
    [jobId],
  );

  const initialStageParam = searchParams.get(
    "stage",
  ) as ApplicationStage | null;

  const [selectedStage, setSelectedStage] = useState<ApplicationStage>(() => {
    if (
      initialStageParam &&
      PIPELINE_STAGES.some((s) => s.id === initialStageParam)
    ) {
      return initialStageParam;
    }
    return "APPLIED";
  });

  const initialTargetAppId =
    searchParams.get("applicationId") || searchParams.get("candidateId");

  const [searchQuery, setSearchQueryState] = useState(
    () => searchParams.get("search") || "",
  );
  const [sortBy, setSortByState] = useState<PipelineSortBy>(() =>
    parseSortByParam(searchParams.get("sortBy")),
  );
  const [selectedAppId, setSelectedAppId] = useState<string | null>(
    () => initialTargetAppId || null,
  );
  const [candidateTab, setCandidateTabState] = useState<string>(() =>
    parseCandidateTabParam(searchParams.get("tab")),
  );
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  // Auto-select the first non-empty stage if user didn't pass stage/appId and APPLIED is empty
  useEffect(() => {
    if (appsLoading || hasAutoSelectedStageRef.current) return;
    if (jobApplications.length === 0) return;

    hasAutoSelectedStageRef.current = true;
    const paramsSnapshot = new URLSearchParams(searchParamsString);
    const hasExplicitStage = Boolean(paramsSnapshot.get("stage"));
    const hasTargetId = Boolean(
      paramsSnapshot.get("applicationId") || paramsSnapshot.get("candidateId"),
    );
    if (hasExplicitStage || hasTargetId || selectedStage !== "APPLIED") {
      return;
    }

    const appliedCount = jobApplications.filter(
      (app) => app.stage === "APPLIED",
    ).length;
    if (appliedCount > 0) return;

    const firstNonEmpty = PIPELINE_STAGES.find((stage) =>
      jobApplications.some((app) => app.stage === stage.id),
    );
    if (firstNonEmpty && firstNonEmpty.id !== "APPLIED") {
      setSelectedStage(firstNonEmpty.id);
      updatePipelineUrl({ stage: firstNonEmpty.id });
    }
  }, [
    appsLoading,
    jobApplications,
    searchParamsString,
    selectedStage,
    updatePipelineUrl,
  ]);

  // Sync only when Next.js searchParams string genuinely changes externally
  useEffect(() => {
    if (lastSyncedSearchRef.current === searchParamsString) {
      selfWrittenSearchesRef.current.clear();
      return;
    }
    if (selfWrittenSearchesRef.current.has(searchParamsString)) {
      selfWrittenSearchesRef.current.delete(searchParamsString);
      return;
    }
    lastSyncedSearchRef.current = searchParamsString;
    const paramsSnapshot = new URLSearchParams(searchParamsString);
    const stageParam = paramsSnapshot.get("stage") as ApplicationStage | null;
    if (stageParam && PIPELINE_STAGES.some((s) => s.id === stageParam)) {
      setSelectedStage(stageParam);
    }
    const urlSearch = paramsSnapshot.get("search") || "";
    setSearchQueryState((prev) =>
      prev.trim() === urlSearch ? prev : urlSearch,
    );
    setSortByState(parseSortByParam(paramsSnapshot.get("sortBy")));
    setCandidateTabState(parseCandidateTabParam(paramsSnapshot.get("tab")));
  }, [searchParamsString]);

  // Sync with browser Back/Forward history navigation
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePopState = () => {
      const paramsSnapshot = new URLSearchParams(window.location.search);
      lastSyncedSearchRef.current = paramsSnapshot.toString();
      const stageParam = paramsSnapshot.get("stage") as ApplicationStage | null;
      if (stageParam && PIPELINE_STAGES.some((s) => s.id === stageParam)) {
        setSelectedStage(stageParam);
      } else {
        setSelectedStage("APPLIED");
      }
      setSearchQueryState(paramsSnapshot.get("search") || "");
      setSortByState(parseSortByParam(paramsSnapshot.get("sortBy")));
      setCandidateTabState(parseCandidateTabParam(paramsSnapshot.get("tab")));

      const urlTargetId =
        paramsSnapshot.get("applicationId") ||
        paramsSnapshot.get("candidateId");
      if (urlTargetId !== handledTargetAppIdRef.current) {
        handledTargetAppIdRef.current = null;
      }
      if (urlTargetId) {
        const matched = jobApplications.find(
          (app) =>
            String(app.id) === String(urlTargetId) ||
            String(app.candidateId) === String(urlTargetId),
        );
        if (matched) {
          handledTargetAppIdRef.current = urlTargetId;
          setSelectedStage(matched.stage);
          setSelectedAppId(matched.id);
        }
      } else {
        setSelectedAppId(null);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [jobApplications]);

  const setSearchQuery = useCallback(
    (value: string) => {
      setSearchQueryState(value);
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
      searchDebounceRef.current = setTimeout(() => {
        searchDebounceRef.current = null;
        updatePipelineUrl({ search: value.trim() || null });
      }, 250);
    },
    [updatePipelineUrl],
  );

  const setSortBy = useCallback(
    (value: PipelineSortBy) => {
      setSortByState(value);
      updatePipelineUrl({ sortBy: value === "newest" ? null : value });
    },
    [updatePipelineUrl],
  );

  const setCandidateTab = useCallback(
    (value: string) => {
      const normalized = parseCandidateTabParam(value);
      setCandidateTabState(normalized);
      updatePipelineUrl({
        tab: normalized === "overview" ? null : normalized,
      });
    },
    [updatePipelineUrl],
  );

  // One-shot deep-link resolution when arriving with applicationId / candidateId
  useEffect(() => {
    if (appsLoading) return;
    if (
      selfWrittenSearchesRef.current.size > 0 &&
      lastSyncedSearchRef.current !== searchParamsString
    ) {
      return;
    }
    const paramsSnapshot = new URLSearchParams(searchParamsString);
    const targetId =
      paramsSnapshot.get("applicationId") || paramsSnapshot.get("candidateId");
    if (!targetId) return;
    if (handledTargetAppIdRef.current === targetId) return;

    const targetApp = jobApplications.find(
      (app) =>
        String(app.id) === String(targetId) ||
        String(app.candidateId) === String(targetId),
    );

    handledTargetAppIdRef.current = targetId;

    if (targetApp) {
      setSelectedStage((prev) =>
        prev === targetApp.stage ? prev : targetApp.stage,
      );
      setSelectedAppId(targetApp.id);
      setMobileDetailOpen(true);
      updatePipelineUrl({
        stage: targetApp.stage,
        applicationId: targetApp.id,
        candidateId: null,
      });

      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = setTimeout(() => {
        scrollTimerRef.current = null;
        const el =
          document.getElementById(`candidate-card-${targetApp.id}`) ||
          document.getElementById(`candidate-card-${targetApp.candidateId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }, 150);
    }
  }, [appsLoading, searchParamsString, jobApplications, updatePipelineUrl]);

  const reconcileSelection = useCallback(
    (filteredCandidates: Application[]) => {
      if (appsLoading) return;

      const paramsSnapshot = new URLSearchParams(searchParamsString);
      const targetId =
        paramsSnapshot.get("applicationId") ||
        paramsSnapshot.get("candidateId");
      const isPendingSelfFlush =
        selfWrittenSearchesRef.current.size > 0 &&
        lastSyncedSearchRef.current !== searchParamsString;
      if (
        !isPendingSelfFlush &&
        targetId &&
        handledTargetAppIdRef.current !== targetId
      ) {
        return;
      }

      if (filteredCandidates.length > 0) {
        const isSelectedInList = filteredCandidates.some(
          (c) =>
            String(c.id) === String(selectedAppId) ||
            String(c.candidateId) === String(selectedAppId),
        );
        if (!selectedAppId || !isSelectedInList) {
          const nextId = filteredCandidates[0].id;
          handledTargetAppIdRef.current = nextId;
          setSelectedAppId(nextId);
          updatePipelineUrl({
            stage: selectedStage,
            applicationId: nextId,
            candidateId: null,
          });
        }
      } else {
        if (selectedAppId !== null) {
          handledTargetAppIdRef.current = null;
          setSelectedAppId(null);
        }
        const browserParams =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search)
            : paramsSnapshot;
        if (
          browserParams.has("applicationId") ||
          browserParams.has("candidateId") ||
          browserParams.get("stage") !== selectedStage
        ) {
          updatePipelineUrl({
            stage: selectedStage,
            applicationId: null,
            candidateId: null,
          });
        }
      }
    },
    [
      appsLoading,
      searchParamsString,
      selectedAppId,
      selectedStage,
      updatePipelineUrl,
    ],
  );

  const markHandledAndSelectCandidate = useCallback(
    (candidateId: string) => {
      handledTargetAppIdRef.current = candidateId;
      setSelectedAppId(candidateId);
      setMobileDetailOpen(true);
      updatePipelineUrl({
        stage: selectedStage,
        applicationId: candidateId,
        candidateId: null,
      });
    },
    [selectedStage, updatePipelineUrl],
  );

  const selectStageWithDefaultCandidate = useCallback(
    (stage: ApplicationStage) => {
      const nextCandidates = filterAndSortPipelineApplications(
        jobApplications,
        stage,
        searchQuery,
        sortBy,
      );
      const nextAppId = nextCandidates[0]?.id ?? null;
      handledTargetAppIdRef.current = nextAppId;
      setSelectedStage(stage);
      setSelectedAppId(nextAppId);
      setMobileDetailOpen(false);
      updatePipelineUrl({
        stage,
        applicationId: nextAppId,
        candidateId: null,
      });
    },
    [jobApplications, searchQuery, sortBy, updatePipelineUrl],
  );

  return {
    selectedStage,
    setSelectedStage,
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    selectedAppId,
    setSelectedAppId,
    candidateTab,
    setCandidateTab,
    mobileDetailOpen,
    setMobileDetailOpen,
    handledTargetAppIdRef,
    updatePipelineUrl,
    reconcileSelection,
    markHandledAndSelectCandidate,
    selectStageWithDefaultCandidate,
  };
}
