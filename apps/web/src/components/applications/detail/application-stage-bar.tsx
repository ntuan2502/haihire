"use client";

import { Trash2 } from "lucide-react";
import { AppButton, MobileOverflowMenu } from "@/components/shared";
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
    <div className="flex items-center justify-between gap-2 sm:gap-3 bg-card text-card-foreground p-3 rounded-xl border border-border shadow-xs">
      <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
        {app && (
          <>
            <StageSelector
              currentStage={app.stage}
              onSelectStage={onSelectStage}
              disabled={!canUpdateStage || isUpdatingStage}
              variant="dropdown"
              className="sm:hidden"
            />
            <StageSelector
              currentStage={app.stage}
              onSelectStage={onSelectStage}
              disabled={!canUpdateStage || isUpdatingStage}
              variant="buttons"
              className="hidden sm:flex"
            />
          </>
        )}
      </div>

      {canDeleteApplication && (
        <div className="flex items-center gap-2 shrink-0">
          <AppButton
            type="button"
            variant="outline"
            icon={Trash2}
            disabled={isDeleting}
            onClick={onOpenDeleteModal}
            className="hidden sm:inline-flex border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            {t("applications.deleteApplication")}
          </AppButton>
          <MobileOverflowMenu
            actions={[
              {
                id: "delete",
                label: t("applications.deleteApplication"),
                icon: Trash2,
                destructive: true,
                disabled: isDeleting,
                onSelect: onOpenDeleteModal,
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}
