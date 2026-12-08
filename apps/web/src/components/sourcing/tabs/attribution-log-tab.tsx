"use client";

import { useI18n } from "@/i18n";
import { useIsMobile } from "@/hooks/use-mobile";
import type { AttributionLogItem, PaginatedResult } from "@haihire/shared";
import type { ApplicationStage } from "@/types";
import { ChannelBadge } from "../channel-badge";
import {
  DataTableCard,
  StageBadge,
  LoadingSpinner,
  Pagination,
} from "@/components/shared";
import { getCandidateDisplayName, formatRelativeTime } from "@/lib/utils";
import { Users } from "lucide-react";
import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface AttributionLogTabProps {
  data?: PaginatedResult<AttributionLogItem>;
  isLoading?: boolean;
  page: number;
  pageSize?: number;
  onPageChange: (newPage: number) => void;
  onPageSizeChange?: (newPageSize: number) => void;
}

export function AttributionLogTab({
  data,
  isLoading,
  page,
  pageSize = 20,
  onPageChange,
  onPageSizeChange,
}: AttributionLogTabProps) {
  const { t, locale } = useI18n();
  const isMobile = useIsMobile();

  const logs = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;

  const footer =
    total > 0 ? (
      <Pagination
        currentPage={page}
        totalPages={totalPages}
        totalItems={total}
        pageSize={pageSize}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        itemLabel={t("sourcing.tabs.attributionLog").toLowerCase()}
      />
    ) : undefined;

  return (
    <div className="space-y-4">
      <DataTableCard footer={footer}>
        {isLoading ? (
          <LoadingSpinner />
        ) : logs.length === 0 ? (
          <div className="px-6 py-12 sm:p-16 text-center flex flex-col items-center justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-4">
              <Users className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-foreground">
              {t("sourcing.attribution.emptyTitle")}
            </h3>
            <p className="text-xs text-muted-foreground max-w-sm mt-1">
              {t("sourcing.attribution.emptyDesc")}
            </p>
          </div>
        ) : isMobile ? (
          <div className="divide-y divide-border">
            {logs.map((log) => {
              const displayName = getCandidateDisplayName(log);
              const appliedTime = formatRelativeTime(log.appliedAt, {
                defaultLanguage: locale,
              });

              return (
                <div key={log.applicationId} className="p-4 space-y-2.5">
                  <div className="min-w-0">
                    <Link
                      href={`/candidates/${log.candidateId}`}
                      className="text-sm font-bold leading-snug text-foreground hover:text-primary transition-colors block break-words"
                    >
                      {displayName}
                    </Link>
                    <p className="text-[11px] text-muted-foreground break-all">
                      {log.candidateEmail}
                    </p>
                  </div>

                  <p className="text-xs font-medium leading-snug text-foreground break-words">
                    {log.jobTitle}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <StageBadge stage={log.stage as ApplicationStage} />
                    <ChannelBadge channel={log.source} size="sm" />
                    <span className="ml-auto text-[11px] font-mono text-muted-foreground whitespace-nowrap tabular-nums shrink-0">
                      {appliedTime}
                    </span>
                  </div>

                  {(log.sourceDetails || log.campaign) && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                      {log.sourceDetails && (
                        <span className="break-words">
                          {t("sourcing.attribution.via")} {log.sourceDetails}
                        </span>
                      )}
                      {log.campaign && (
                        <span className="font-mono break-all">
                          • {log.campaign}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <Table className="min-w-[720px]">
            <TableHeader>
              <TableRow>
                <TableHead className="px-5">
                  {t("sourcing.attribution.candidate")}
                </TableHead>
                <TableHead>{t("sourcing.attribution.job")}</TableHead>
                <TableHead>{t("sourcing.attribution.source")}</TableHead>
                <TableHead>{t("sourcing.attribution.campaign")}</TableHead>
                <TableHead className="text-center">
                  {t("common.status")}
                </TableHead>
                <TableHead className="px-5 text-right">
                  {t("sourcing.attribution.applied")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="font-medium">
              {logs.map((log) => {
                const displayName = getCandidateDisplayName(log);
                const appliedTime = formatRelativeTime(log.appliedAt, {
                  defaultLanguage: locale,
                });

                return (
                  <TableRow key={log.applicationId}>
                    <TableCell className="py-3.5 px-5 max-w-[220px]">
                      <div className="min-w-0">
                        <Link
                          href={`/candidates/${log.candidateId}`}
                          className="font-bold text-foreground hover:text-primary transition-colors truncate block"
                          title={displayName}
                        >
                          {displayName}
                        </Link>
                        <p
                          className="text-[11px] text-muted-foreground truncate"
                          title={log.candidateEmail}
                        >
                          {log.candidateEmail}
                        </p>
                      </div>
                    </TableCell>

                    <TableCell className="py-3.5 px-4 max-w-[180px] text-foreground font-medium">
                      <span className="block truncate" title={log.jobTitle}>
                        {log.jobTitle}
                      </span>
                    </TableCell>

                    <TableCell className="py-3.5 px-4 max-w-[180px]">
                      <div className="space-y-0.5 min-w-0">
                        <ChannelBadge channel={log.source} size="sm" />
                        {log.sourceDetails && (
                          <p
                            className="text-[10px] text-muted-foreground truncate"
                            title={log.sourceDetails}
                          >
                            {t("sourcing.attribution.via")} {log.sourceDetails}
                          </p>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="py-3.5 px-4 max-w-[160px] text-muted-foreground">
                      <span
                        className="block truncate"
                        title={log.campaign || undefined}
                      >
                        {log.campaign || "—"}
                      </span>
                    </TableCell>

                    <TableCell className="py-3.5 px-4 text-center">
                      <StageBadge stage={log.stage as ApplicationStage} />
                    </TableCell>

                    <TableCell className="py-3.5 px-5 text-right text-muted-foreground font-mono text-[11px] whitespace-nowrap tabular-nums">
                      {appliedTime}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </DataTableCard>
    </div>
  );
}
