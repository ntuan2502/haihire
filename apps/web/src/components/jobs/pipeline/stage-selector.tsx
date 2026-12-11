"use client";

import { useId, useMemo } from "react";
import type { ApplicationStage } from "@haihire/shared";
import { CustomSelect } from "@/components/shared";
import {
  usePipelineStages,
  canTransition,
  getTransitionDisabledReason,
} from "@/lib/stages";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

export interface StageSelectorProps {
  currentStage: ApplicationStage;
  onSelectStage: (targetStage: ApplicationStage) => void | Promise<void>;
  disabled?: boolean;
  isLoading?: boolean;
  className?: string;
  variant?: "dropdown" | "buttons";
  dropdownSize?: "sm" | "default";
}

/**
 * StageSelector Component
 *
 * Enforces the recruitment workflow state machine in the UI.
 * Prevents invalid stage transitions by filtering / disabling disallowed stages
 * and providing contextual tooltip feedback.
 */
export function StageSelector({
  currentStage,
  onSelectStage,
  disabled = false,
  isLoading = false,
  className = "",
  variant = "dropdown",
  dropdownSize = "default",
}: StageSelectorProps) {
  const { t } = useI18n();
  const pipelineStages = usePipelineStages();
  const dropdownId = useId();

  const stageOptions = useMemo(() => {
    return pipelineStages.map((stage) => {
      const allowed = canTransition(currentStage, stage.id);
      const isCurrent = currentStage === stage.id;
      const reason =
        !allowed && !isCurrent
          ? getTransitionDisabledReason(currentStage, stage.id, t)
          : "";
      return {
        ...stage,
        allowed,
        isCurrent,
        reason,
      };
    });
  }, [currentStage, pipelineStages, t]);

  const handleStageClick = (targetStage: ApplicationStage) => {
    if (disabled || isLoading) return;
    if (!canTransition(currentStage, targetStage)) {
      return;
    }
    onSelectStage(targetStage);
  };

  if (variant === "dropdown") {
    // In dropdown mode, filter to only valid next stages (excluding current and invalid stages)
    const validNextStages = stageOptions.filter(
      (opt) => !opt.isCurrent && opt.allowed,
    );

    return (
      <CustomSelect
        id={dropdownId}
        aria-label={t("pipeline.moveToStage")}
        placeholder={t("pipeline.moveToStage")}
        value=""
        disabled={disabled || isLoading || validNextStages.length === 0}
        onChange={(next) => {
          if (next) {
            handleStageClick(next as ApplicationStage);
          }
        }}
        options={validNextStages.map((stage) => ({
          value: stage.id,
          label: stage.actionLabel,
        }))}
        size={dropdownSize}
        className={cn("w-full max-w-full", className)}
      />
    );
  }

  // variant === "buttons"
  return (
    <div className={cn("flex items-center gap-2 flex-wrap", className)}>
      {stageOptions
        .filter((stage) => !stage.isCurrent)
        .map((stage) => {
          const isButtonDisabled = disabled || isLoading || !stage.allowed;
          return (
            <button
              key={stage.id}
              type="button"
              disabled={isButtonDisabled}
              title={stage.reason || stage.actionLabel}
              onClick={() => handleStageClick(stage.id)}
              className={cn(
                "h-9 px-3.5 rounded-md text-sm font-semibold shadow-xs inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                stage.allowed
                  ? `${stage.btnBg} ${stage.btnHover} text-white cursor-pointer disabled:opacity-50`
                  : "bg-muted text-muted-foreground cursor-not-allowed opacity-50 shadow-none border border-border",
              )}
            >
              <span>{stage.actionLabel}</span>
              <span
                className={cn(
                  "inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-xs leading-none tabular-nums",
                  stage.allowed
                    ? "bg-white/20"
                    : "bg-background/80 text-muted-foreground",
                )}
              >
                {stage.stepNumber}
              </span>
            </button>
          );
        })}
    </div>
  );
}
