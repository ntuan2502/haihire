"use client";

import { useState } from "react";
import { useLocalization } from "@/components/providers/localization-provider";
import { useAiStatusQuery } from "@/hooks/use-ai-setting-queries";
import {
  useApplication,
  useTriggerAiScoreMutation,
} from "@/hooks/use-application-queries";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { Application } from "@/types";
import { AiScoreCardBody } from "./ai-score-card-body";
import { AiScoreCardHeader } from "./ai-score-card-header";

export interface AiScoreCardProps {
  application: Application;
  canScore: boolean;
  variant?: "full" | "compact";
}

interface ScoreRunTrigger {
  prevUpdatedAt: string | null;
}

export function AiScoreCard(props: AiScoreCardProps) {
  // Keying by application.id resets local card/polling state cleanly without useEffect.
  return <AiScoreCardInner key={props.application.id} {...props} />;
}

function AiScoreCardInner({
  application,
  canScore,
  variant = "full",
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

        if (runTrigger) {
          const finishedTriggeredRun =
            Boolean(latestEval) &&
            (latestEval?.status === "COMPLETED" ||
              latestEval?.status === "FAILED") &&
            latestEval?.updatedAt !== runTrigger.prevUpdatedAt;
          return finishedTriggeredRun ? false : 2500;
        }

        return latestStatus === "PENDING" || latestStatus === "PROCESSING"
          ? 2500
          : false;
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

  const handleRunScore = async () => {
    const prevUpdatedAt = evaluation?.updatedAt ?? null;
    try {
      await scoreMutation.mutateAsync(application.id);
      toast.info(t("applications.aiEvaluation.queuedToast"));
      setRunTrigger({ prevUpdatedAt });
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
        isCompact ? "p-4 space-y-3" : "p-4 sm:p-5 space-y-4",
      )}
    >
      <AiScoreCardHeader
        isCompact={isCompact}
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
        isFailed={isFailed}
        isUnscored={isUnscored}
        hasScore={hasScore}
        effectiveScore={effectiveScore}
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
