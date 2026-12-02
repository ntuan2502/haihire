"use client";

import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import {
  DataTableCard,
  SortableTableHead,
} from "@/components/shared/data-table";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/shared/pagination";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ApplicationsTableRow } from "./applications-table-row";
import type { Application, Job } from "@/types";
import type { SortField, SortDirection } from "../types";
import { useI18n } from "@/i18n";

interface ApplicationsTableViewProps {
  baseApplications: Application[];
  paginatedApps: Application[];
  jobMap: Map<string, Job>;
  visibleColumns: {
    candidate: boolean;
    email: boolean;
    job: boolean;
    status: boolean;
    score: boolean;
    applied: boolean;
  };
  sortField: SortField;
  sortDirection: SortDirection;
  handleSort: (field: SortField) => void;
  onSelectApp: (app: Application) => void;
  onDeleteApp: (app: Application) => void;
  canEdit?: boolean;
  currentPage: number;
  totalPages: number;
  totalCount: number;
  rowsPerPage: number;
  onPageChangeHandler: (page: number) => void;
  onPageSizeChangeHandler: (size: number) => void;
}

export function ApplicationsTableView({
  baseApplications,
  paginatedApps,
  jobMap,
  visibleColumns,
  sortField,
  sortDirection,
  handleSort,
  onSelectApp,
  onDeleteApp,
  canEdit,
  currentPage,
  totalPages,
  totalCount,
  rowsPerPage,
  onPageChangeHandler,
  onPageSizeChangeHandler,
}: ApplicationsTableViewProps) {
  const router = useRouter();
  const { t } = useI18n();

  if (baseApplications.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card text-card-foreground px-6 py-12 sm:p-16 text-center shadow-xs w-full my-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-4">
          <FileText className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
        </div>
        <h3 className="text-base font-semibold text-foreground">
          {t("applications.noApplicationsYet")}
        </h3>
        <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-6">
          {t("applications.noApplicationsYetDesc")}
        </p>
        <Button
          onClick={() => router.push("/jobs")}
          className="h-9 px-4 text-xs font-semibold gap-1.5 cursor-pointer"
        >
          {t("applications.viewActiveJobs")}
        </Button>
      </div>
    );
  }

  const sortableColumns: Array<{ id: SortField; label: string }> = [
    { id: "candidate", label: t("applications.columns.candidate") },
    { id: "email", label: t("applications.columns.email") },
    { id: "job", label: t("applications.columns.job") },
    { id: "status", label: t("common.status") },
    { id: "score", label: t("applications.columns.score") },
    { id: "applied", label: t("applications.columns.applied") },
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
          onPageChange={onPageChangeHandler}
          onPageSizeChange={onPageSizeChangeHandler}
          itemLabel={t("nav.applications").toLowerCase()}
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
                  onSort={() => handleSort(col.id)}
                />
              );
            })}
            <TableHead className="px-4 sm:px-5 text-right min-w-[100px]">
              {t("common.actions")}
            </TableHead>
          </TableRow>
        </TableHeader>

        {/* Table Body */}
        <TableBody>
          {paginatedApps.map((application) => (
            <ApplicationsTableRow
              key={application.id}
              application={application}
              job={
                application.jobId ? jobMap.get(application.jobId) || null : null
              }
              visibleColumns={visibleColumns}
              onSelectApp={onSelectApp}
              onDeleteApp={onDeleteApp}
              canEdit={canEdit}
            />
          ))}
        </TableBody>
      </Table>
    </DataTableCard>
  );
}
