"use client";

import { useRouter } from "next/navigation";
import {
  Building2,
  Eye,
  FileText,
  Loader2,
  Mail,
  Search,
  Trash2,
} from "lucide-react";
import {
  DataTableCard,
  SortableTableHead,
  AppButton,
  Pagination,
  StageBadge,
} from "@/components/shared";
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
import { useHasPermission } from "@/hooks/use-has-permission";
import { useIsMobile } from "@/hooks/use-mobile";
import { getJobTypeLabel } from "@/lib/jobs";
import { formatRelativeTime, getCandidateDisplayName } from "@/lib/utils";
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
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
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
  paginatedApps,
  jobMap,
  visibleColumns,
  sortField,
  sortDirection,
  handleSort,
  hasActiveFilters = false,
  onResetFilters,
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
  const { t, locale } = useI18n();
  const isMobile = useIsMobile();
  const canDeleteApplication = useHasPermission("application:delete");

  if (paginatedApps.length === 0) {
    const showFilteredEmpty = hasActiveFilters && Boolean(onResetFilters);
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card text-card-foreground px-6 py-12 sm:p-16 text-center shadow-xs w-full">
        <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-4">
          {showFilteredEmpty ? (
            <Search className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
          ) : (
            <FileText className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
          )}
        </div>
        <h3 className="text-base font-semibold text-foreground">
          {showFilteredEmpty
            ? t("applications.noMatchingApplications")
            : t("applications.noApplicationsYet")}
        </h3>
        <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-6">
          {showFilteredEmpty
            ? t("applications.noMatchingApplicationsDesc")
            : t("applications.noApplicationsYetDesc")}
        </p>
        {showFilteredEmpty ? (
          <AppButton type="button" variant="outline" onClick={onResetFilters}>
            {t("jobs.resetAll")}
          </AppButton>
        ) : (
          <AppButton type="button" onClick={() => router.push("/jobs")}>
            {t("applications.viewActiveJobs")}
          </AppButton>
        )}
      </div>
    );
  }

  const pagination = (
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
  );

  if (isMobile) {
    return (
      <div className="space-y-3">
        <div className="space-y-2.5">
          {paginatedApps.map((application) => {
            const job = application.jobId
              ? jobMap.get(application.jobId) || null
              : null;
            const displayName = getCandidateDisplayName(application);
            const jobTypeLabel = getJobTypeLabel(job?.type, t);
            const isScoring =
              application.aiScoreStatus === "PENDING" ||
              application.aiScoreStatus === "PROCESSING";

            return (
              <article
                key={application.id}
                onClick={() => onSelectApp(application)}
                className="rounded-xl border border-border bg-card text-card-foreground p-3.5 shadow-xs space-y-2.5 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectApp(application);
                    }}
                    className="min-w-0 flex-1 text-left text-sm font-semibold text-foreground hover:text-primary transition-colors break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded cursor-pointer"
                  >
                    {displayName}
                  </button>
                  <StageBadge stage={application.stage} className="shrink-0" />
                </div>

                <div className="space-y-1 text-xs text-muted-foreground">
                  {job && (
                    <div className="flex items-start gap-1.5">
                      <Building2
                        className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 leading-snug">
                        <p className="font-medium text-foreground break-words">
                          {job.title || t("candidates.role")}
                        </p>
                        {jobTypeLabel && (
                          <p className="text-xs text-muted-foreground font-normal">
                            {jobTypeLabel}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {application.candidateEmail && (
                    <div className="flex items-start gap-1.5">
                      <Mail
                        className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-all">
                        {application.candidateEmail}
                      </span>
                    </div>
                  )}
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
                    {isScoring ? (
                      <span
                        title={t("applications.aiEvaluation.scoringInProgress")}
                        className="inline-flex items-center gap-1 text-primary"
                      >
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                        <span className="sr-only">
                          {t("applications.aiEvaluation.scoringInProgress")}
                        </span>
                      </span>
                    ) : typeof application.matchScore === "number" ? (
                      <span className="font-mono tabular-nums font-semibold text-foreground">
                        {application.matchScore}%
                      </span>
                    ) : (
                      <span className="tabular-nums">—</span>
                    )}
                    <span aria-hidden="true">•</span>
                    <span className="tabular-nums">
                      {formatRelativeTime(application.createdAt, {
                        defaultLanguage: locale,
                      })}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-1 ml-auto shrink-0">
                    <AppButton
                      variant="ghost"
                      size="icon-sm"
                      icon={Eye}
                      href={`/applications/${application.id}`}
                      onClick={(e) => e.stopPropagation()}
                      title={t("common.view")}
                      aria-label={`${t("common.view")}: ${displayName}`}
                      className="text-muted-foreground hover:text-foreground"
                    />
                    {canEdit && canDeleteApplication && (
                      <AppButton
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        icon={Trash2}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteApp(application);
                        }}
                        title={t("common.delete")}
                        aria-label={`${t("common.delete")}: ${displayName}`}
                        className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      />
                    )}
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

  const sortableColumns: Array<{ id: SortField; label: string }> = [
    { id: "candidate", label: t("applications.columns.candidate") },
    { id: "email", label: t("applications.columns.email") },
    { id: "job", label: t("applications.columns.job") },
    { id: "status", label: t("common.status") },
    { id: "score", label: t("applications.columns.score") },
    { id: "applied", label: t("applications.columns.applied") },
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
