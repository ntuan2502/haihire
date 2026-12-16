"use client";

import type { ReactNode } from "react";
import { Mail, Phone, Building2, Clock } from "lucide-react";
import { AppButton, StageBadge } from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { cn, normalizeEmailAddress } from "@/lib/utils";
import type { ApplicationStage } from "@/types";

export interface ApplicationDetailHeaderProps {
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
 * contact metadata, rejection reason, and action controls.
 */
export function ApplicationDetailHeader({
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
  const normalizedEmail = normalizeEmailAddress(candidateEmail);

  return (
    <div className="@container">
      <div className="rounded-xl border border-border bg-card text-card-foreground p-4 sm:p-5 shadow-xs flex flex-col @xl:flex-row @xl:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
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
            <StageBadge stage={stage} />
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
                <div className="flex items-center gap-1.5 min-w-0">
                  <Building2
                    className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-foreground font-semibold break-words">
                    {jobTitle}
                  </span>
                  {jobTypeLabel && (
                    <span className="text-muted-foreground font-normal shrink-0">
                      <span aria-hidden="true">· </span>
                      <span>{jobTypeLabel}</span>
                    </span>
                  )}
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

          {stage === "REJECTED" && rejectionReason && (
            <div className="mt-2 rounded-lg border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 px-2.5 py-1.5 text-xs text-rose-700 dark:text-rose-300 break-words [overflow-wrap:anywhere]">
              <span className="font-medium">
                {t("applications.rejectionReasonLabel")}:{" "}
              </span>
              <span>{rejectionReason}</span>
            </div>
          )}
        </div>

        {(extraActions || (canSendEmail && onOpenSendEmail)) && (
          <div
            className={cn(
              "items-center justify-end gap-2 shrink-0 flex-wrap w-full @xl:w-auto @xl:ml-auto",
              extraActions ? "flex" : "hidden @xl:flex",
            )}
          >
            {extraActions}
            {canSendEmail && onOpenSendEmail && (
              <AppButton
                type="button"
                icon={Mail}
                onClick={onOpenSendEmail}
                className="hidden @xl:inline-flex"
              >
                {t("email.sendEmailAction")}
              </AppButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
