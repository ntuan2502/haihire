"use client";

import { Mail, Phone, Eye, Pencil, Trash2 } from "lucide-react";
import { AppButton } from "@/components/shared";
import { TableCell, TableRow } from "@/components/ui/table";
import { useHasPermission } from "@/hooks/use-has-permission";
import {
  formatDate,
  getCandidateDisplayName,
  type CandidateItem,
} from "@/lib/utils";
import { useI18n } from "@/i18n";
import type { CandidateVisibleColumns } from "../toolbar/candidates-column-picker";

export interface CandidateTableRowProps {
  candidate: CandidateItem;
  visibleColumns: CandidateVisibleColumns;
  canEdit: boolean;
  onSelect: (candidate: CandidateItem) => void;
  onDelete: (candidate: CandidateItem) => void;
}

export function CandidateTableRow({
  candidate,
  visibleColumns,
  canEdit: _canEdit,
  onSelect,
  onDelete,
}: CandidateTableRowProps) {
  const { t } = useI18n();
  const canUpdateCandidate = useHasPermission("candidate:update");
  const canDeleteCandidate = useHasPermission("candidate:delete");
  const displayName = getCandidateDisplayName(candidate.candidate ?? candidate);

  return (
    <TableRow onClick={() => onSelect(candidate)} className="cursor-pointer">
      {/* Name */}
      {visibleColumns.name && (
        <TableCell className="px-4 sm:px-5 font-semibold text-foreground whitespace-nowrap">
          <button
            type="button"
            title={displayName}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(candidate);
            }}
            className="text-left font-semibold text-foreground hover:text-primary transition-colors truncate block max-w-[220px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded cursor-pointer"
          >
            {displayName}
          </button>
        </TableCell>
      )}

      {/* Email */}
      {visibleColumns.email && (
        <TableCell className="px-4 sm:px-5 whitespace-nowrap">
          <span
            title={candidate.email || undefined}
            className="inline-flex items-center gap-1.5 text-muted-foreground max-w-[220px]"
          >
            <Mail
              className="h-3.5 w-3.5 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
            <span className="truncate">{candidate.email}</span>
          </span>
        </TableCell>
      )}

      {/* Phone */}
      {visibleColumns.phone && (
        <TableCell className="px-4 sm:px-5 whitespace-nowrap">
          {candidate.phone ? (
            <span className="inline-flex items-center gap-1.5 text-foreground/90 tabular-nums">
              <Phone
                className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span>{candidate.phone}</span>
            </span>
          ) : (
            <span className="text-muted-foreground/60">—</span>
          )}
        </TableCell>
      )}

      {/* Applications Count */}
      {visibleColumns.applications && (
        <TableCell className="px-4 sm:px-5 text-muted-foreground whitespace-nowrap tabular-nums">
          {candidate.applicationsCount}
        </TableCell>
      )}

      {/* Added Date */}
      {visibleColumns.added && (
        <TableCell className="px-4 sm:px-5 text-muted-foreground whitespace-nowrap tabular-nums">
          {formatDate(candidate.createdAt)}
        </TableCell>
      )}

      {/* Latest note */}
      {visibleColumns.quickNotes && (
        <TableCell className="px-4 sm:px-5 max-w-xs">
          {candidate.latestNote?.content ? (
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="inline-block text-xs text-foreground/80 truncate max-w-[190px]"
                title={candidate.latestNote.content}
              >
                {candidate.latestNote.content}
              </span>
              {(candidate.notesCount ?? 0) > 1 && (
                <span
                  title={t("applications.notesStream.notesCount", {
                    count: candidate.notesCount!,
                  })}
                  className="inline-flex items-center rounded-full bg-secondary px-1.5 py-0.5 text-xs font-semibold tabular-nums text-secondary-foreground shrink-0"
                >
                  +{candidate.notesCount! - 1}
                </span>
              )}
            </div>
          ) : (
            <span className="text-muted-foreground/60">—</span>
          )}
        </TableCell>
      )}

      {/* Actions */}
      <TableCell className="px-4 sm:px-5 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-1">
          <AppButton
            variant="ghost"
            size="icon-sm"
            icon={Eye}
            href={`/candidates/${candidate.id}`}
            onClick={(e) => e.stopPropagation()}
            className="text-muted-foreground hover:text-foreground"
            title={t("common.view")}
            aria-label={`${t("common.view")}: ${displayName}`}
          />

          {canUpdateCandidate && (
            <AppButton
              variant="ghost"
              size="icon-sm"
              icon={Pencil}
              href={`/candidates/${candidate.id}/edit`}
              onClick={(e) => e.stopPropagation()}
              className="text-muted-foreground hover:text-foreground"
              title={t("common.edit")}
              aria-label={`${t("common.edit")}: ${displayName}`}
            />
          )}

          {canDeleteCandidate && (
            <AppButton
              type="button"
              variant="ghost"
              size="icon-sm"
              icon={Trash2}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(candidate);
              }}
              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              title={t("common.delete")}
              aria-label={`${t("common.delete")}: ${displayName}`}
            />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
