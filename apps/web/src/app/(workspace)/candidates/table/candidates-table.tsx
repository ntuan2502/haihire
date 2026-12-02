"use client";

import {
  DataTableCard,
  SortableTableHead,
} from "@/components/shared/data-table";
import { Pagination } from "@/components/shared/pagination";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useI18n } from "@/i18n";
import type { CandidateItem } from "@/lib/utils";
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

  const sortableColumns: { id: SortField; label: string }[] = [
    { id: "name", label: t("candidates.columns.name") },
    { id: "email", label: t("candidates.columns.email") },
    { id: "phone", label: t("candidates.columns.phone") },
    { id: "applications", label: t("candidates.columns.applications") },
    { id: "added", label: t("candidates.columns.added") },
  ];

  return (
    <DataTableCard
      footer={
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
      }
    >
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
                />
              );
            })}

            {visibleColumns.quickNotes && (
              <TableHead className="px-4 sm:px-5 whitespace-normal">
                {t("candidates.columns.quickNotes")}
              </TableHead>
            )}

            <TableHead className="px-4 sm:px-5 text-right min-w-[100px]">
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
