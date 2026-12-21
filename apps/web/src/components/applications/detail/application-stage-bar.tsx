"use client";

import type { ReactNode } from "react";
import { Mail, Trash2 } from "lucide-react";
import {
  AppButton,
  MobileOverflowMenu,
  type MobileOverflowAction,
} from "@/components/shared";
import { StageSelector } from "@/components/jobs/pipeline/stage-selector";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { Application, ApplicationStage } from "@/types";

export interface ApplicationStageBarProps {
  app: Application | null | undefined;
  isUpdatingStage: boolean;
  isDeleting?: boolean;
  leadingAction?: ReactNode;
  onSelectStage: (stage: ApplicationStage) => void;
  onOpenSendEmail?: () => void;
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
  leadingAction,
  onSelectStage,
  onOpenSendEmail,
  onOpenDeleteModal,
}: ApplicationStageBarProps) {
  const { t } = useI18n();
  const canUpdateStage = useHasPermission("application:update_stage");
  const canSendEmail = useHasPermission("email:send");
  const canDeleteApplication = useHasPermission("application:delete");

  const mobileOverflowActions: MobileOverflowAction[] = [
    ...(canSendEmail && onOpenSendEmail
      ? [
          {
            id: "send-email",
            label: t("email.sendEmailAction"),
            icon: Mail,
            onSelect: onOpenSendEmail,
          },
        ]
      : []),
    ...(canDeleteApplication
      ? [
          {
            id: "delete",
            label: t("applications.deleteApplication"),
            icon: Trash2,
            destructive: true,
            disabled: isDeleting,
            onSelect: onOpenDeleteModal,
          },
        ]
      : []),
  ];

  return (
    <div className="@container flex items-center justify-between gap-2 sm:gap-3 bg-card text-card-foreground px-3 py-2 rounded-xl border border-border shadow-xs">
      {leadingAction}
      <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
        {app && (
          <>
            <StageSelector
              currentStage={app.stage}
              onSelectStage={onSelectStage}
              disabled={!canUpdateStage || isUpdatingStage}
              variant="dropdown"
              className="@3xl:hidden w-full sm:max-w-xs"
            />
            <StageSelector
              currentStage={app.stage}
              onSelectStage={onSelectStage}
              disabled={!canUpdateStage || isUpdatingStage}
              variant="buttons"
              className="hidden @3xl:flex"
            />
          </>
        )}
      </div>

      {(canDeleteApplication || mobileOverflowActions.length > 0) && (
        <div
          className={cn(
            "flex items-center gap-2 shrink-0",
            !canDeleteApplication && "@xl:hidden",
          )}
        >
          {canDeleteApplication && (
            <AppButton
              type="button"
              variant="outline"
              icon={Trash2}
              disabled={isDeleting}
              onClick={onOpenDeleteModal}
              className="hidden @xl:inline-flex border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              {t("applications.deleteApplication")}
            </AppButton>
          )}
          <MobileOverflowMenu
            actions={mobileOverflowActions}
            visibility="always"
            className="@xl:hidden"
          />
        </div>
      )}
    </div>
  );
}
