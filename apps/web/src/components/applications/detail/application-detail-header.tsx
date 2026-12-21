"use client";

import type { ReactNode } from "react";
import { Mail, Phone, Building2, Clock, Trash2 } from "lucide-react";
import {
  AppButton,
  MobileOverflowMenu,
  type MobileOverflowAction,
  StageBadge,
} from "@/components/shared";
import { StageSelector } from "@/components/jobs/pipeline/stage-selector";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { cn, normalizeEmailAddress } from "@/lib/utils";
import type { Application, ApplicationStage } from "@/types";

export interface ApplicationDetailHeaderProps {
  app?: Application | null;
  isUpdatingStage?: boolean;
  isDeleting?: boolean;
  onSelectStage?: (stage: ApplicationStage) => void;
  onOpenDeleteModal?: () => void;
  leadingAction?: ReactNode;
  candidateName: string;
  stage?: ApplicationStage;
  rejectionReason?: string | null;
  candidateEmail: string;
  candidatePhone?: string;
  jobTitle?: string;
  jobTypeLabel?: string;
  appliedDate: string;
  onOpenSendEmail?: () => void;
  extraActions?: ReactNode;
  headingLevel?: "h1" | "h2";
}

/**
 * Shared application header card displaying stage badge,
 * contact metadata, rejection reason, consistent stage dropdown,
 * always-visible Email CTA, and destructive overflow menu.
 */
export function ApplicationDetailHeader({
  app,
  isUpdatingStage = false,
  isDeleting = false,
  onSelectStage,
  onOpenDeleteModal,
  leadingAction,
  candidateName,
  stage,
  rejectionReason,
  candidateEmail,
  candidatePhone,
  jobTitle,
  jobTypeLabel,
  appliedDate,
  onOpenSendEmail,
  extraActions,
  headingLevel = "h1",
}: ApplicationDetailHeaderProps) {
  const { t } = useI18n();
  const canSendEmail = useHasPermission("email:send");
  const canUpdateStage = useHasPermission("application:update_stage");
  const canDeleteApplication = useHasPermission("application:delete");
  const normalizedEmail = normalizeEmailAddress(candidateEmail);

  const effectiveStage = stage ?? app?.stage;
  const effectiveRejectionReason = rejectionReason ?? app?.rejectionReason;
  const showStageDropdown = Boolean(app && onSelectStage);

  const overflowActions: MobileOverflowAction[] = [
    ...(canDeleteApplication && onOpenDeleteModal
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

  const hasActions =
    Boolean(extraActions) ||
    showStageDropdown ||
    Boolean(canSendEmail && onOpenSendEmail) ||
    overflowActions.length > 0;

  return (
    <div className="@container">
      <div className="rounded-xl border border-border bg-card text-card-foreground p-4 sm:p-5 shadow-xs flex flex-col @2xl:flex-row @2xl:items-center justify-between gap-3.5">
        <div className="space-y-1.5 min-w-0 flex-1">
          {leadingAction && <div className="mb-1">{leadingAction}</div>}
          <div className="flex items-center gap-2 flex-wrap">
            {headingLevel === "h2" ? (
              <h2 className="text-lg sm:text-xl font-bold text-foreground break-words">
                {candidateName}
              </h2>
            ) : (
              <h1 className="text-lg sm:text-2xl font-bold text-foreground break-words">
                {candidateName}
              </h1>
            )}
            <StageBadge stage={effectiveStage} />
          </div>

          <div className="flex items-center gap-x-3 gap-y-1 text-xs text-muted-foreground flex-wrap">
            {normalizedEmail && (
              <a
                href={`mailto:${normalizedEmail}`}
                className="flex items-center gap-1 hover:text-primary transition-colors min-w-0 break-all"
              >
                <Mail
                  className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
                <span>{normalizedEmail}</span>
              </a>
            )}
            {candidatePhone && (
              <a
                href={`tel:${candidatePhone}`}
                className="flex items-center gap-1 hover:text-primary transition-colors"
              >
                <Phone
                  className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
                <span className="tabular-nums">{candidatePhone}</span>
              </a>
            )}
          </div>

          {(jobTitle || appliedDate) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-0.5 min-w-0">
              {jobTitle && (
                <div className="flex items-start gap-1.5 min-w-0">
                  <Building2
                    className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                  <p className="min-w-0 leading-snug break-words">
                    <span className="text-foreground font-semibold">
                      {jobTitle}
                    </span>
                    {jobTypeLabel && (
                      <span className="text-muted-foreground font-normal">
                        <span aria-hidden="true"> · </span>
                        <span>{jobTypeLabel}</span>
                      </span>
                    )}
                  </p>
                </div>
              )}
              <span className="text-muted-foreground flex items-center gap-1 tabular-nums shrink-0">
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>
                  {t("applications.applied")} {appliedDate}
                </span>
              </span>
            </div>
          )}

          {effectiveStage === "REJECTED" && effectiveRejectionReason && (
            <div className="mt-2 inline-flex flex-wrap items-baseline gap-1 max-w-2xl rounded-lg border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 px-2.5 py-1.5 text-xs text-rose-700 dark:text-rose-300 break-words [overflow-wrap:anywhere]">
              <span className="font-semibold">
                {t("applications.rejectionReasonLabel")}:
              </span>
              <span>{effectiveRejectionReason}</span>
            </div>
          )}
        </div>

        {hasActions && (
          <div
            className={cn(
              "flex flex-wrap items-center gap-2 shrink-0 w-full @2xl:w-auto @2xl:justify-end @2xl:ml-auto",
            )}
          >
            {extraActions}
            {showStageDropdown && app && onSelectStage && (
              <div className="flex-1 min-w-[155px] @sm:flex-none @sm:w-48">
                <StageSelector
                  currentStage={app.stage}
                  onSelectStage={onSelectStage}
                  disabled={!canUpdateStage || isUpdatingStage}
                  variant="dropdown"
                  className="w-full"
                />
              </div>
            )}
            {canSendEmail && onOpenSendEmail && (
              <AppButton
                type="button"
                icon={Mail}
                onClick={onOpenSendEmail}
                className="shrink-0"
              >
                {t("email.sendEmailAction")}
              </AppButton>
            )}
            {overflowActions.length > 0 && (
              <MobileOverflowMenu
                actions={overflowActions}
                visibility="always"
                ariaLabel={t("common.actions")}
                className="shrink-0"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
