"use client";

import { Eye } from "lucide-react";
import type { OrganizationAuditLogRecord } from "@/lib/api";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatDateTime } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SettingsLogTable } from "@/components/settings/settings-log-table";
import { AppButton, Pagination, UserAvatar } from "@/components/shared";
import {
  formatAuditSummary,
  getAuditActionBadge,
  getAuditResourceLabel,
  resolveAuditActor,
} from "./audit-log-formatters";

export interface AuditLogListProps {
  logs: OrganizationAuditLogRecord[];
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onInspect: (log: OrganizationAuditLogRecord) => void;
}

/**
 * Responsive audit log table (desktop) and card stack (mobile).
 */
export function AuditLogList({
  logs,
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onInspect,
}: AuditLogListProps) {
  const { t } = useI18n();
  const { localization } = useLocalization();
  const isMobile = useIsMobile();

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  if (isMobile) {
    return (
      <div className="space-y-3">
        <div className="space-y-2.5">
          {logs.map((log) => {
            const badge = getAuditActionBadge(log.action, t);
            const actor = resolveAuditActor(log, localization);

            return (
              <article
                key={log.id}
                onClick={() => onInspect(log)}
                className="rounded-xl border border-border bg-card p-3.5 shadow-xs space-y-2.5 cursor-pointer"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {getAuditResourceLabel(log.resource, t)}
                    </span>
                  </div>
                  <time
                    dateTime={log.createdAt}
                    className="text-[11px] font-mono tabular-nums text-muted-foreground"
                  >
                    {formatDateTime(log.createdAt, localization)}
                  </time>
                </div>

                <p className="text-xs font-medium text-foreground break-words leading-relaxed">
                  {formatAuditSummary(log, t)}
                </p>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-border/60"
                  onClick={(e) => e.stopPropagation()}
                >
                  {actor.name ? (
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <UserAvatar
                        name={actor.name}
                        avatarUrl={actor.avatarUrl}
                        size="xs"
                        rounded="full"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="font-semibold text-foreground text-xs truncate">
                          {actor.name}
                        </div>
                        {actor.email && (
                          <div className="text-[11px] text-muted-foreground truncate">
                            {actor.email}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground min-w-0 flex-1">
                      {t("settings.auditLog.systemActor")}
                    </span>
                  )}

                  <AppButton
                    variant="outline"
                    size="xs"
                    type="button"
                    icon={Eye}
                    onClick={() => onInspect(log)}
                    aria-label={t("settings.auditLog.viewDetails")}
                    className="ml-auto shrink-0"
                  >
                    {t("settings.auditLog.viewDetails")}
                  </AppButton>
                </div>
              </article>
            );
          })}
        </div>

        {total > 0 && (
          <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-xs">
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalItems={total}
              pageSize={pageSize}
              onPageChange={onPageChange}
              onPageSizeChange={onPageSizeChange}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <SettingsLogTable
      footer={
        total > 0 ? (
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={total}
            pageSize={pageSize}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            className="px-4 py-3 border-t border-border bg-muted/30"
          />
        ) : undefined
      }
    >
      <Table
        containerClassName="w-full"
        className="min-w-[740px] border-collapse"
      >
        <TableHeader>
          <TableRow>
            <TableHead className="py-3">
              {t("settings.auditLog.colTimestamp")}
            </TableHead>
            <TableHead className="py-3">
              {t("settings.auditLog.colActor")}
            </TableHead>
            <TableHead className="py-3">
              {t("settings.auditLog.colAction")}
            </TableHead>
            <TableHead className="py-3">
              {t("settings.auditLog.colSummary")}
            </TableHead>
            <TableHead className="py-3 text-right">
              {t("settings.auditLog.colMetadata")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {logs.map((log) => {
            const badge = getAuditActionBadge(log.action, t);
            const actor = resolveAuditActor(log, localization);

            return (
              <TableRow
                key={log.id}
                onClick={() => onInspect(log)}
                className="hover:bg-muted/40 cursor-pointer"
              >
                <TableCell className="py-3.5 px-4 text-xs font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                  {formatDateTime(log.createdAt, localization)}
                </TableCell>
                <TableCell className="py-3.5 px-4 whitespace-nowrap">
                  {actor.name ? (
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        name={actor.name}
                        avatarUrl={actor.avatarUrl}
                        size="xs"
                        rounded="full"
                      />
                      <div className="leading-tight">
                        <div className="font-semibold text-foreground text-xs">
                          {actor.name}
                        </div>
                        {actor.email && (
                          <div className="text-[11px] text-muted-foreground">
                            {actor.email}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {t("settings.auditLog.systemActor")}
                    </span>
                  )}
                </TableCell>
                <TableCell className="py-3.5 px-4 whitespace-nowrap">
                  <div className="space-y-1">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    <div className="text-[11px] text-muted-foreground">
                      {getAuditResourceLabel(log.resource, t)}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="py-3.5 px-4 text-xs text-foreground min-w-52 max-w-md">
                  <div className="line-clamp-2 font-medium">
                    {formatAuditSummary(log, t)}
                  </div>
                </TableCell>
                <TableCell
                  className="py-3.5 px-4 text-right whitespace-nowrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  <AppButton
                    variant="ghost"
                    size="sm"
                    type="button"
                    icon={Eye}
                    onClick={() => onInspect(log)}
                    aria-label={t("settings.auditLog.viewDetails")}
                  >
                    {t("settings.auditLog.viewDetails")}
                  </AppButton>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </SettingsLogTable>
  );
}
