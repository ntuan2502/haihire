"use client";

import { Eye } from "lucide-react";
import { SettingsLogTable } from "@/components/settings/settings-log-table";
import { SettingsCard } from "@/components/settings/settings-card";
import { Suspense, useState } from "react";
import {
  getEmailTemplateTypeLabel,
  type EmailLog,
} from "@/lib/email-templates";
import { useI18n } from "@/i18n";
import { formatDateTime } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AppButton,
  LoadingSpinner,
  CustomSelect,
  Pagination,
  SearchInput,
} from "@/components/shared";
import { EmailDeliveryStatusBadge } from "@/components/email/email-delivery-status-badge";
import { EmailPreviewModal } from "@/components/email/email-preview-modal";
import { useEmailLogs } from "@/hooks/use-queries";
import { useTableParams } from "@/hooks/use-table-params";

function EmailLogsPageContent() {
  const { t } = useI18n();
  const isMobile = useIsMobile();

  // Synchronized URL Query State for Outbox / Logs pagination & filtering
  const {
    page: logPage,
    limit: logLimit,
    search: logSearch,
    searchInput,
    setSearchInput,
    setPage: setLogPage,
    setLimit: setLogLimit,
    getParam,
    setParam,
  } = useTableParams({ defaultLimit: 20 });
  const logStatusFilter = getParam("status", "ALL") || "ALL";
  const [viewingLog, setViewingLog] = useState<EmailLog | null>(null);

  const {
    data: remoteLogsResponse,
    isLoading: logsLoading,
    isError: logsError,
    refetch: refetchLogs,
  } = useEmailLogs({
    page: logPage,
    limit: logLimit,
    search: logSearch.trim() || undefined,
    status: logStatusFilter !== "ALL" ? logStatusFilter : undefined,
  });

  const logs = remoteLogsResponse?.data || [];
  const totalLogs = remoteLogsResponse?.total || 0;
  const totalPages = remoteLogsResponse?.totalPages || 1;

  return (
    <div className="space-y-4 w-full min-w-0">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 w-full">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            {t("email.outboxTitle")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("email.outboxDesc")}
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
          <SearchInput
            value={searchInput}
            onChange={setSearchInput}
            debounceMs={0}
            placeholder={t("email.searchRecipient")}
            aria-label={t("email.searchRecipient")}
            className="w-full sm:w-64"
          />

          <CustomSelect
            id="email-logs-status-filter"
            aria-label={`${t("common.status")}: ${
              logStatusFilter === "SENT"
                ? t("email.statusSent")
                : logStatusFilter === "SIMULATED"
                  ? t("email.statusSimulated")
                  : logStatusFilter === "FAILED"
                    ? t("email.statusFailed")
                    : t("email.allStatuses")
            }`}
            value={logStatusFilter}
            onChange={(val) =>
              setParam("status", val === "ALL" ? null : val, true)
            }
            options={[
              { value: "ALL", label: t("email.allStatuses") },
              { value: "SENT", label: t("email.statusSent") },
              { value: "SIMULATED", label: t("email.statusSimulated") },
              { value: "FAILED", label: t("email.statusFailed") },
            ]}
            className="w-full sm:w-44"
            triggerClassName="w-full"
          />
        </div>
      </div>

      {/* Outbox List / Table */}
      {logsError ? (
        <SettingsCard>
          <div
            role="alert"
            className="flex flex-col items-start gap-3 py-2 text-sm text-destructive"
          >
            <p>{t("email.logsLoadError")}</p>
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetchLogs?.()}
            >
              {t("common.retry")}
            </AppButton>
          </div>
        </SettingsCard>
      ) : isMobile ? (
        <div className="space-y-3">
          {logsLoading && logs.length === 0 ? (
            <LoadingSpinner />
          ) : logs.length === 0 ? (
            <SettingsCard className="py-8 text-center text-sm text-muted-foreground">
              {t("email.noLogsFound")}
            </SettingsCard>
          ) : (
            <div className="space-y-2.5">
              {logs.map((log) => (
                <article
                  key={log.id}
                  className="rounded-xl border border-border bg-card p-3.5 shadow-xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground break-words">
                        {log.subject}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5 break-words">
                        {log.candidateName || log.recipientName || "—"} ·{" "}
                        {log.candidateEmail || log.recipientEmail || "—"}
                      </p>
                    </div>
                    <EmailDeliveryStatusBadge status={log.status} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-border/60">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-secondary text-secondary-foreground border border-border">
                        {log.templateName ||
                          getEmailTemplateTypeLabel(log.templateType, t)}
                      </span>
                      <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                        {formatDateTime(log.sentAt)}
                      </span>
                    </div>
                    <AppButton
                      type="button"
                      variant="outline"
                      size="xs"
                      icon={Eye}
                      onClick={() => setViewingLog(log)}
                      className="ml-auto shrink-0"
                    >
                      {t("email.viewDetails")}
                    </AppButton>
                  </div>
                </article>
              ))}
            </div>
          )}

          {totalLogs > 0 && (
            <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-xs">
              <Pagination
                currentPage={logPage}
                totalPages={totalPages}
                totalItems={totalLogs}
                pageSize={logLimit}
                pageSizeOptions={[10, 20, 50, 100]}
                onPageChange={(p) => setLogPage(p)}
                onPageSizeChange={(size) => setLogLimit(size)}
                itemLabel={t("email.logItemLabel")}
              />
            </div>
          )}
        </div>
      ) : (
        <SettingsLogTable
          footer={
            totalLogs > 0 ? (
              <div className="px-4 py-3 border-t border-border bg-muted/30">
                <Pagination
                  currentPage={logPage}
                  totalPages={totalPages}
                  totalItems={totalLogs}
                  pageSize={logLimit}
                  pageSizeOptions={[10, 20, 50, 100]}
                  onPageChange={(p) => setLogPage(p)}
                  onPageSizeChange={(size) => setLogLimit(size)}
                  itemLabel={t("email.logItemLabel")}
                />
              </div>
            ) : undefined
          }
        >
          <Table containerClassName="w-full" className="min-w-[640px]">
            <TableHeader>
              <TableRow>
                <TableHead className="py-3">{t("email.thSentAt")}</TableHead>
                <TableHead className="py-3">{t("email.thRecipient")}</TableHead>
                <TableHead className="py-3">{t("email.thTemplate")}</TableHead>
                <TableHead className="py-3">{t("email.thSubject")}</TableHead>
                <TableHead className="py-3">{t("common.status")}</TableHead>
                <TableHead className="py-3 text-right">
                  {t("common.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logsLoading && logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <LoadingSpinner />
                  </TableCell>
                </TableRow>
              ) : logs.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    {t("email.noLogsFound")}
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((log) => {
                  const dateStr = formatDateTime(log.sentAt);

                  return (
                    <TableRow key={log.id} className="hover:bg-muted/40">
                      <TableCell className="px-4 py-3 text-muted-foreground font-mono text-[11px] whitespace-nowrap tabular-nums">
                        {dateStr}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <div className="font-semibold text-foreground">
                          {log.candidateName || log.recipientName || "—"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {log.candidateEmail || log.recipientEmail || "—"}
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-secondary text-secondary-foreground border border-border">
                          {log.templateName ||
                            getEmailTemplateTypeLabel(log.templateType, t)}
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3 max-w-xs min-w-40 wrap-anywhere text-foreground font-medium">
                        {log.subject}
                      </TableCell>
                      <TableCell className="px-4 py-3 whitespace-nowrap">
                        <EmailDeliveryStatusBadge status={log.status} />
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right whitespace-nowrap">
                        <AppButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          icon={Eye}
                          onClick={() => setViewingLog(log)}
                        >
                          {t("email.viewDetails")}
                        </AppButton>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </SettingsLogTable>
      )}

      {/* Log Detail Modal using shared EmailPreviewModal */}
      {viewingLog && (
        <EmailPreviewModal
          isOpen={!!viewingLog}
          onClose={() => setViewingLog(null)}
          subject={viewingLog.subject}
          body={viewingLog.body}
          senderName={viewingLog.senderName}
          senderEmail={viewingLog.senderEmail}
          candidateName={
            viewingLog.candidateName || viewingLog.recipientName || undefined
          }
          candidateEmail={
            viewingLog.candidateEmail || viewingLog.recipientEmail || undefined
          }
          templateName={
            viewingLog.templateName ||
            getEmailTemplateTypeLabel(viewingLog.templateType, t)
          }
          status={viewingLog.status}
          date={viewingLog.sentAt}
          errorMessage={viewingLog.errorMessage}
        />
      )}
    </div>
  );
}

export default function EmailLogsPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <EmailLogsPageContent />
    </Suspense>
  );
}
