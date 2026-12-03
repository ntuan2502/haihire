"use client";

import { Trash2 } from "lucide-react";
import { AppButton } from "@/components/shared";
import { StageSelector } from "@/components/jobs/pipeline/stage-selector";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import type { Application, ApplicationStage } from "@/types";

export interface ApplicationStageBarProps {
  app: Application | null | undefined;
  isUpdatingStage: boolean;
  isDeleting?: boolean;
  onSelectStage: (stage: ApplicationStage) => void;
  onOpenDeleteModal: () => void;
}

/**
 * Shared stage transition bar with delete action
 * used across Application Detail and Pipeline Candidate Detail.
 */
export function ApplicationStageBar({
  app,
  isUpdatingStage,
  isDeleting = false,
  onSelectStage,
  onOpenDeleteModal,
}: ApplicationStageBarProps) {
  const { t } = useI18n();
  const canUpdateStage = useHasPermission("application:update_stage");
  const canDeleteApplication = useHasPermission("application:delete");

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card text-card-foreground p-3 rounded-xl border border-border shadow-xs">
      <div className="flex items-center gap-2 flex-wrap">
        {app && (
          <StageSelector
            currentStage={app.stage}
            onSelectStage={onSelectStage}
            disabled={!canUpdateStage || isUpdatingStage}
            variant="buttons"
          />
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {canDeleteApplication && (
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            icon={Trash2}
            disabled={isDeleting}
            onClick={onOpenDeleteModal}
            className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive shadow-xs"
          >
            <span>{t("applications.deleteApplication")}</span>
          </AppButton>
        )}
      </div>
    </div>
  );
}
