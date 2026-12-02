"use client";

import Link from "next/link";
import {
  Briefcase,
  Calendar,
  Clock,
  ExternalLink,
  FileText,
} from "lucide-react";
import { useLocalization } from "@/components/providers/localization-provider";
import { useI18n } from "@/i18n";
import { formatDate, getCandidateDisplayName, getInitials } from "@/lib/utils";
import type { Candidate } from "@/types";

export interface CandidateEditSummaryCardProps {
  candidate: Candidate;
}

/**
 * Read-only contextual summary shown in the left column when editing a candidate.
 */
export function CandidateEditSummaryCard({
  candidate,
}: CandidateEditSummaryCardProps) {
  const { t } = useI18n();
  const { localization, isConfigured } = useLocalization();

  const displayName = getCandidateDisplayName(candidate, localization);
  const initials = getInitials(displayName);
  const applicationsCount =
    candidate.applicationsCount ?? candidate.applications?.length ?? 0;
  const documentsCount =
    candidate.allDocuments?.length ?? (candidate.resumeUrl ? 1 : 0);
  const dateOverrides = isConfigured ? localization : undefined;

  return (
    <div data-testid="candidate-edit-summary-card" className="space-y-4">
      {/* Avatar & Identity */}
      <div className="flex items-center gap-3">
        <div className="h-11 w-11 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-semibold shrink-0">
          {initials}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground truncate">
            {displayName}
          </p>
          <p className="text-xs text-muted-foreground truncate">
            {candidate.email}
          </p>
        </div>
      </div>

      {/* Quick Metadata Grid */}
      <div className="grid grid-cols-2 gap-3 border-t border-border pt-4 text-xs">
        <div className="space-y-0.5">
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Briefcase className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{t("candidates.applicationsTab")}</span>
          </span>
          <p className="font-semibold text-foreground tabular-nums">
            {applicationsCount}
          </p>
        </div>

        <div className="space-y-0.5">
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{t("candidates.documentsTab")}</span>
          </span>
          <p className="font-semibold text-foreground tabular-nums">
            {documentsCount}
          </p>
        </div>

        <div className="space-y-0.5">
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{t("candidates.columns.added")}</span>
          </span>
          <p className="font-semibold text-foreground">
            {formatDate(candidate.createdAt, undefined, dateOverrides)}
          </p>
        </div>

        <div className="space-y-0.5">
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{t("common.updated")}</span>
          </span>
          <p className="font-semibold text-foreground">
            {formatDate(
              candidate.updatedAt || candidate.createdAt,
              undefined,
              dateOverrides,
            )}
          </p>
        </div>
      </div>

      {/* Footer Hint + Profile Link */}
      <div className="border-t border-border pt-3.5 space-y-2">
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          {t("candidates.editDocumentsHint")}
        </p>
        <Link
          href={`/candidates/${candidate.id}`}
          data-testid="candidate-edit-view-profile-link"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <span>{t("candidates.duplicate.viewProfile")}</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
