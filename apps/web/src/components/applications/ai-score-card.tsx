"use client";

import { useEffect, useState } from "react";
import { useLocalization } from "@/components/providers";
import {
  useAiStatusQuery,
  useApplication,
  useTriggerAiScoreMutation,
} from "@/hooks/use-queries";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { Application } from "@/types";
import { AiScoreCardBody } from "./ai-score-card-body";
import { AiScoreCardHeader } from "./ai-score-card-header";

export const AI_SCORE_SLOW_THRESHOLD_MS = 90_000;
export const AI_SCORE_MAX_POLL_MS = 210_000;

export interface AiScoreCardProps {
  application: Application;
  canScore: boolean;
  variant?: "full" | "compact";
  collapsible?: boolean;
}

interface ScoreRunTrigger {
  prevUpdatedAt: string | null;
  startedAt: number;
}

function parseTimestampMs(value?: string | null): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function AiScoreCard(props: AiScoreCardProps) {
  // Keying by application.id resets local card/polling state cleanly without useEffect.
  return <AiScoreCardInner key={props.application.id} {...props} />;
}

function AiScoreCardInner({
  application,
  canScore,
  variant = "full",
  collapsible = true,
}: AiScoreCardProps) {
  const { t } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const [showQuestions, setShowQuestions] = useState(false);
  const [isCardCollapsed, setIsCardCollapsed] = useState(false);
  const [expandedState, setExpandedState] = useState<{
    evalKey: string;
    keys: string[];
  }>({ evalKey: "", keys: [] });
  const [runTrigger, setRunTrigger] = useState<ScoreRunTrigger | null>(null);
  const [mountNowMs] = useState(() => Date.now());
  const [nowMs, setNowMs] = useState(() => mountNowMs);

  const { data: aiStatus } = useAiStatusQuery();
  const canManageIntegrations = useHasPermission(
    "settings:manage_integrations",
  );
  const scoreMutation = useTriggerAiScoreMutation();

  const propEvaluation = application.aiEvaluation ?? null;
  const propStatus =
    propEvaluation?.status ?? application.aiScoreStatus ?? null;
  const propScore =
    propEvaluation?.overallScore ?? application.matchScore ?? null;
  const propHasScore = typeof propScore === "number";

  const shouldHydrateInitial =
    Boolean(application.id) &&
    (Boolean(runTrigger) ||
      propStatus === "PENDING" ||
      propStatus === "PROCESSING" ||
      (!propEvaluation &&
        (propHasScore ||
          propStatus === "COMPLETED" ||
          propStatus === "FAILED")));

  const { data: detailedApplication } = useApplication(
    shouldHydrateInitial ? application.id : null,
    undefined,
    {
      refetchInterval: (query) => {
        const latestEval = query.state.data?.aiEvaluation ?? null;
        const latestStatus =
          latestEval?.status ?? query.state.data?.aiScoreStatus ?? propStatus;

        let finished = false;
        let stillInFlight =
          latestStatus === "PENDING" || latestStatus === "PROCESSING";

        if (runTrigger) {
          finished =
            Boolean(latestEval) &&
            (latestEval?.status === "COMPLETED" ||
              latestEval?.status === "FAILED") &&
            latestEval?.updatedAt !== runTrigger.prevUpdatedAt;
          stillInFlight = !finished;
        }

        if (!stillInFlight) {
          return false;
        }

        const startedMs =
          runTrigger && !finished
            ? runTrigger.startedAt
            : (parseTimestampMs(
                latestEval?.updatedAt ?? propEvaluation?.updatedAt,
              ) ?? mountNowMs);
        const elapsedMs = Math.max(0, Date.now() - startedMs);

        if (elapsedMs >= AI_SCORE_MAX_POLL_MS) {
          return false;
        }
        return elapsedMs >= AI_SCORE_SLOW_THRESHOLD_MS ? 5000 : 2500;
      },
    },
  );

  const detailEval = detailedApplication?.aiEvaluation ?? null;
  const hasServerStartedRun =
    detailEval?.status === "PENDING" || detailEval?.status === "PROCESSING";
  const hasServerFinishedTriggeredRun =
    Boolean(runTrigger) &&
    Boolean(detailEval) &&
    (detailEval?.status === "COMPLETED" || detailEval?.status === "FAILED") &&
    detailEval?.updatedAt !== runTrigger?.prevUpdatedAt;

  const isOptimisticPending = Boolean(
    runTrigger && !hasServerStartedRun && !hasServerFinishedTriggeredRun,
  );

  const evaluation = detailEval ?? propEvaluation;
  const effectiveStatus = isOptimisticPending
    ? "PENDING"
    : (evaluation?.status ??
      detailedApplication?.aiScoreStatus ??
      application.aiScoreStatus ??
      null);
  const effectiveScore =
    evaluation?.overallScore ??
    detailedApplication?.matchScore ??
    application.matchScore ??
    null;
  const isInFlight =
    effectiveStatus === "PENDING" || effectiveStatus === "PROCESSING";
  const isFailed = effectiveStatus === "FAILED";
  const hasScore = typeof effectiveScore === "number";
  const isUnscored = !hasScore && !isInFlight && !isFailed;
  const isCompact = variant === "compact";
  const isAiEnabled = Boolean(
    aiStatus?.features?.APPLICATION_SCORING?.enabled ?? aiStatus?.enabled,
  );
  const criteriaResults = evaluation?.criteriaResults ?? null;

  const currentEvalKey = `${application.id}:${evaluation?.id ?? ""}:${evaluation?.scoredAt ?? ""}`;
  const expandedKeys =
    expandedState.evalKey === currentEvalKey ? expandedState.keys : [];

  const inFlightStartedAtMs =
    runTrigger && !hasServerFinishedTriggeredRun
      ? runTrigger.startedAt
      : isInFlight
        ? (parseTimestampMs(evaluation?.updatedAt) ?? mountNowMs)
        : null;
  const elapsedInFlightMs =
    isInFlight && inFlightStartedAtMs !== null
      ? Math.max(0, nowMs - inFlightStartedAtMs)
      : 0;
  const isTakingLong =
    isInFlight && elapsedInFlightMs >= AI_SCORE_SLOW_THRESHOLD_MS;
  const hasPollingTimedOut =
    isInFlight && elapsedInFlightMs >= AI_SCORE_MAX_POLL_MS;

  useEffect(() => {
    if (!isInFlight || hasPollingTimedOut) {
      return;
    }
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 5_000);
    return () => clearInterval(timer);
  }, [isInFlight, hasPollingTimedOut]);

  const handleRunScore = async () => {
    const prevUpdatedAt = evaluation?.updatedAt ?? null;
    try {
      await scoreMutation.mutateAsync(application.id);
      const startedAt = Date.now();
      toast.info(t("applications.aiEvaluation.queuedToast"));
      setNowMs(startedAt);
      setRunTrigger({ prevUpdatedAt, startedAt });
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, t, "errors.GENERIC_ERROR"));
    }
  };

  if (!canScore && !hasScore && !isInFlight && !isFailed) {
    return null;
  }

  const allExpanded = Boolean(
    criteriaResults &&
    criteriaResults.length > 0 &&
    criteriaResults.every((item) => expandedKeys.includes(item.key)),
  );

  const toggleExpandAll = () => {
    if (!criteriaResults) return;
    setExpandedState({
      evalKey: currentEvalKey,
      keys: allExpanded ? [] : criteriaResults.map((item) => item.key),
    });
  };

  const toggleCriterion = (key: string) => {
    const next = expandedKeys.includes(key)
      ? expandedKeys.filter((k) => k !== key)
      : [...expandedKeys, key];
    setExpandedState({ evalKey: currentEvalKey, keys: next });
  };

  return (
    <div
      data-testid="ai-score-card"
      className={cn(
        "rounded-xl border border-border bg-card text-card-foreground shadow-xs",
        isCompact ? "p-4 space-y-3" : "p-5 sm:p-6 space-y-4",
      )}
    >
      <AiScoreCardHeader
        isCompact={isCompact}
        collapsible={collapsible}
        isUnscored={isUnscored}
        hasScore={hasScore}
        effectiveScore={effectiveScore}
        criteriaResults={criteriaResults}
        evaluation={evaluation}
        isCardCollapsed={isCardCollapsed}
        onToggleCardCollapse={() => setIsCardCollapsed((prev) => !prev)}
        allExpanded={allExpanded}
        onToggleExpandAll={toggleExpandAll}
        canScore={canScore}
        isAiEnabled={isAiEnabled}
        aiStatusLoaded={Boolean(aiStatus)}
        canManageIntegrations={canManageIntegrations}
        isInFlight={isInFlight}
        isTriggerPending={scoreMutation.isPending}
        onRunScore={handleRunScore}
      />

      <AiScoreCardBody
        isCompact={isCompact}
        isCardCollapsed={isCardCollapsed}
        isInFlight={isInFlight}
        isTakingLong={isTakingLong}
        hasPollingTimedOut={hasPollingTimedOut}
        isFailed={isFailed}
        isUnscored={isUnscored}
        evaluation={evaluation}
        criteriaResults={criteriaResults}
        expandedKeys={expandedKeys}
        onToggleCriterion={toggleCriterion}
        showQuestions={showQuestions}
        onToggleQuestions={() => setShowQuestions((prev) => !prev)}
        aiStatusLoaded={Boolean(aiStatus)}
        isAiEnabled={isAiEnabled}
        canScore={canScore}
        isTriggerPending={scoreMutation.isPending}
        onRunScore={handleRunScore}
        localization={localization}
        isLocalizationConfigured={isConfigured}
      />
    </div>
  );
}
