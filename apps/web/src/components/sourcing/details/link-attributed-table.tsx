"use client";

import { useI18n } from "@/i18n";
import { useIsMobile } from "@/hooks/use-mobile";
import type { AttributedApplicationDetailItem } from "@haihire/shared";
import { DataTableCard, StageBadge } from "@/components/shared";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Users } from "lucide-react";
import Link from "next/link";
import { getCandidateDisplayName, formatRelativeTime } from "@/lib/utils";

interface LinkAttributedTableProps {
  items: AttributedApplicationDetailItem[];
}

export function LinkAttributedTable({ items }: LinkAttributedTableProps) {
  const { t, locale } = useI18n();
  const isMobile = useIsMobile();

  return (
    <DataTableCard>
      <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-2 border-b border-border">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <Users className="h-4 w-4" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-bold text-foreground">
            {t("sourcing.details.attributedTitle")}
          </h3>
        </div>
        <span className="text-xs font-semibold text-muted-foreground tabular-nums">
          {t("sourcing.details.attributedShown", { count: items.length })}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="py-12 text-center space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            {t("sourcing.details.noCandidates")}
          </p>
        </div>
      ) : isMobile ? (
        <div className="divide-y divide-border">
          {items.map((item) => {
            const displayName = getCandidateDisplayName(item);
            const appliedTime = formatRelativeTime(item.appliedAt, {
              defaultLanguage: locale,
            });

            return (
              <div key={item.applicationId} className="p-4 space-y-2.5">
                <div className="min-w-0">
                  <Link
                    href={`/candidates/${item.candidateId}`}
                    className="text-sm font-bold leading-snug text-foreground hover:text-primary transition-colors block break-words"
                  >
                    {displayName}
                  </Link>
                  <p className="text-[11px] text-muted-foreground break-all">
                    {item.candidateEmail}
                  </p>
                </div>

                <p className="text-xs font-medium leading-snug text-foreground break-words">
                  {item.jobTitle}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <StageBadge stage={item.stage} />
                  <span className="text-[11px] font-mono text-muted-foreground whitespace-nowrap tabular-nums shrink-0">
                    {appliedTime}
                  </span>
                </div>

                {(item.referrer || item.campaign) && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground font-mono">
                    {item.referrer && (
                      <span className="break-all">{item.referrer}</span>
                    )}
                    {item.campaign && (
                      <span className="break-all">• {item.campaign}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <Table className="min-w-[680px]">
          <TableHeader>
            <TableRow>
              <TableHead className="py-3 px-5">
                {t("sourcing.details.colCandidate")}
              </TableHead>
              <TableHead className="py-3">
                {t("sourcing.details.colJob")}
              </TableHead>
              <TableHead className="py-3">
                {t("sourcing.details.colReferrer")}
              </TableHead>
              <TableHead className="py-3">
                {t("sourcing.details.colCampaign")}
              </TableHead>
              <TableHead className="py-3 text-center">
                {t("common.status")}
              </TableHead>
              <TableHead className="py-3 px-5 text-right">
                {t("sourcing.details.colApplied")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="font-medium">
            {items.map((item) => {
              const displayName = getCandidateDisplayName(item);
              const appliedTime = formatRelativeTime(item.appliedAt, {
                defaultLanguage: locale,
              });

              return (
                <TableRow key={item.applicationId}>
                  <TableCell className="py-3.5 px-5 max-w-[200px]">
                    <div className="min-w-0">
                      <Link
                        href={`/candidates/${item.candidateId}`}
                        className="font-bold text-foreground hover:text-primary transition-colors truncate block"
                        title={displayName}
                      >
                        {displayName}
                      </Link>
                      <p
                        className="text-[11px] text-muted-foreground truncate"
                        title={item.candidateEmail}
                      >
                        {item.candidateEmail}
                      </p>
                    </div>
                  </TableCell>

                  <TableCell className="py-3.5 px-4 max-w-[160px] text-foreground font-medium">
                    <span className="block truncate" title={item.jobTitle}>
                      {item.jobTitle}
                    </span>
                  </TableCell>

                  <TableCell className="py-3.5 px-4 max-w-[160px] text-muted-foreground font-mono text-[11px]">
                    <span
                      className="block truncate"
                      title={item.referrer || undefined}
                    >
                      {item.referrer || "—"}
                    </span>
                  </TableCell>

                  <TableCell className="py-3.5 px-4 max-w-[140px]">
                    {item.campaign ? (
                      <span
                        className="font-mono text-[11px] text-muted-foreground block truncate"
                        title={item.campaign}
                      >
                        {item.campaign}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>

                  <TableCell className="py-3.5 px-4 text-center">
                    <StageBadge stage={item.stage} />
                  </TableCell>

                  <TableCell className="py-3.5 px-5 text-right text-muted-foreground font-medium whitespace-nowrap tabular-nums">
                    {appliedTime}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </DataTableCard>
  );
}
