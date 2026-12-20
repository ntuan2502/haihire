"use client";

import {
  Briefcase,
  Eye,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Trash2,
} from "lucide-react";
import {
  CountBadge,
  DataTableCard,
  MobileOverflowMenu,
  type MobileOverflowAction,
  Pagination,
  SortableTableHead,
} from "@/components/shared";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useIsBelowLg } from "@/hooks/use-below-lg";
import { useIsMobile } from "@/hooks/use-mobile";
import { useI18n } from "@/i18n";
import {
  formatDate,
  getCandidateDisplayName,
  type CandidateItem,
} from "@/lib/utils";
import type {
  SortField,
  SortDirection,
} from "../hooks/use-candidates-filter-sort";
import type { CandidateVisibleColumns } from "../toolbar/candidates-column-picker";
import { CandidateTableRow } from "./candidate-table-row";

export interface CandidatesTableProps {
  candidates: CandidateItem[];
  visibleColumns: CandidateVisibleColumns;
  sortField: SortField;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
  canEdit: boolean;
  onSelectCandidate: (candidate: CandidateItem) => void;
  onDeleteCandidate: (candidate: CandidateItem) => void;
  currentPage: number;
  totalPages: number;
  totalCount: number;
  rowsPerPage: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export function CandidatesTable({
  candidates,
  visibleColumns,
  sortField,
  sortDirection,
  onSort,
  canEdit,
  onSelectCandidate,
  onDeleteCandidate,
  currentPage,
  totalPages,
  totalCount,
  rowsPerPage,
  onPageChange,
  onPageSizeChange,
}: CandidatesTableProps) {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const isBelowLg = useIsBelowLg();
  const useCardLayout = isMobile || isBelowLg;
  const canUpdateCandidate = useHasPermission("candidate:update");
  const canDeleteCandidate = useHasPermission("candidate:delete");

  const pagination = (
    <Pagination
      currentPage={currentPage}
      totalPages={totalPages}
      totalItems={totalCount}
      pageSize={rowsPerPage}
      pageSizeOptions={[10, 20, 50, 100]}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
      itemLabel={t("candidates.candidateName").toLowerCase()}
    />
  );

  if (useCardLayout) {
    return (
      <div className="space-y-3">
        <div className="space-y-2.5">
          {candidates.map((candidate) => {
            const displayName = getCandidateDisplayName(
              candidate.candidate ?? candidate,
            );
            const mobileActions: MobileOverflowAction[] = [
              {
                id: "view",
                label: t("common.view"),
                icon: Eye,
                href: `/candidates/${candidate.id}`,
              },
              ...(canUpdateCandidate
                ? [
                    {
                      id: "edit",
                      label: t("common.edit"),
                      icon: Pencil,
                      href: `/candidates/${candidate.id}/edit`,
                    },
                  ]
                : []),
              ...(canDeleteCandidate
                ? [
                    {
                      id: "delete",
                      label: t("common.delete"),
                      icon: Trash2,
                      destructive: true,
                      onSelect: () => onDeleteCandidate(candidate),
                    },
                  ]
                : []),
            ];

            return (
              <article
                key={candidate.id}
                onClick={() => onSelectCandidate(candidate)}
                className="rounded-xl border border-border bg-card text-card-foreground p-3.5 shadow-xs space-y-2.5 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectCandidate(candidate);
                    }}
                    className="min-w-0 flex-1 text-left text-sm font-semibold text-foreground hover:text-primary transition-colors break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded cursor-pointer"
                  >
                    {displayName}
                  </button>
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="shrink-0"
                  >
                    <MobileOverflowMenu
                      visibility="always"
                      size="sm"
                      ariaLabel={`${t("common.actions")}: ${displayName}`}
                      actions={mobileActions}
                    />
                  </div>
                </div>

                <div className="space-y-1 text-xs text-muted-foreground">
                  {candidate.email && (
                    <div className="flex items-start gap-1.5">
                      <Mail
                        className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-all">
                        {candidate.email}
                      </span>
                    </div>
                  )}

                  {candidate.phone && (
                    <div className="flex items-center gap-1.5">
                      <Phone
                        className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">{candidate.phone}</span>
                    </div>
                  )}

                  {candidate.latestNote?.content && (
                    <div className="flex items-start gap-1.5 pt-0.5">
                      <MessageSquare
                        className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                        <span className="text-foreground/80 line-clamp-2">
                          {candidate.latestNote.content}
                        </span>
                        {(candidate.notesCount ?? 0) > 1 && (
                          <CountBadge
                            count={`+${candidate.notesCount! - 1}`}
                            size="sm"
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Briefcase
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{candidate.applicationsCount}</span>
                    </span>
                    <span aria-hidden="true">•</span>
                    <span>{formatDate(candidate.createdAt)}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-xs">
          {pagination}
        </div>
      </div>
    );
  }

  const sortableColumns: { id: SortField; label: string }[] = [
    { id: "name", label: t("candidates.columns.name") },
    { id: "email", label: t("candidates.columns.email") },
    { id: "phone", label: t("candidates.columns.phone") },
    { id: "applications", label: t("candidates.columns.applications") },
    { id: "added", label: t("candidates.columns.added") },
  ];

  return (
    <DataTableCard footer={pagination}>
      <Table>
        {/* Table Header */}
        <TableHeader>
          <TableRow>
            {sortableColumns.map((col) => {
              if (!visibleColumns[col.id]) return null;
              return (
                <SortableTableHead
                  key={col.id}
                  label={col.label}
                  isSorted={sortField === col.id}
                  sortDirection={sortDirection}
                  onSort={() => onSort(col.id)}
                  className="px-1.5 2xl:px-3.5"
                />
              );
            })}

            {visibleColumns.quickNotes && (
              <TableHead className="px-1.5 2xl:px-3.5 whitespace-nowrap">
                {t("candidates.columns.quickNotes")}
              </TableHead>
            )}

            <TableHead className="px-1.5 2xl:px-3 text-right min-w-[96px] 2xl:min-w-[116px]">
              {t("common.actions")}
            </TableHead>
          </TableRow>
        </TableHeader>

        {/* Table Body */}
        <TableBody>
          {candidates.map((candidate) => (
            <CandidateTableRow
              key={candidate.id}
              candidate={candidate}
              visibleColumns={visibleColumns}
              canEdit={canEdit}
              onSelect={onSelectCandidate}
              onDelete={onDeleteCandidate}
            />
          ))}
        </TableBody>
      </Table>
    </DataTableCard>
  );
}
