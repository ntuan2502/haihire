"use client";

import { combineDateTimeInTimezone } from "@haihire/shared";
import { Suspense, useMemo, useState } from "react";
import { Download, History, Settings2 } from "lucide-react";
import { useTableParams } from "@/hooks/use-table-params";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers";
import {
  useHasPermission,
  usePermissionState,
} from "@/hooks/use-has-permission";
import { useAuditLogActorsQuery, useAuditLogsQuery } from "@/hooks/use-queries";
import { organizationsApi, type OrganizationAuditLogRecord } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AppButton,
  LoadingSpinner,
  MobileOverflowMenu,
  PageHeader,
  StatusState,
} from "@/components/shared";
import {
  AuditLogFilters,
  type AuditDateRangePreset,
} from "@/components/settings/audit-log/audit-log-filters";
import { AuditLogDetailDrawer } from "@/components/settings/audit-log/audit-log-detail-drawer";
import { AuditLogEntityTimeline } from "@/components/settings/audit-log/audit-log-entity-timeline";
import { AuditLogList } from "@/components/settings/audit-log/audit-log-list";
import { AuditLogStatsBar } from "@/components/settings/audit-log/audit-log-stats-bar";

const PAGE_SIZE = 20;

const DATE_PRESET_MS: Record<
  Exclude<AuditDateRangePreset, "all" | "custom">,
  number
> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

function parseCustomDateBound(
  rawDate: string,
  timeHm: "00:00:00" | "23:59:59",
  timezone?: string | null,
  endOfSecond = false,
): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return undefined;
  try {
    const iso = combineDateTimeInTimezone(rawDate, timeHm, timezone);
    const ms = new Date(iso).getTime();
    if (!Number.isFinite(ms)) return undefined;
    return new Date(endOfSecond ? ms + 999 : ms).toISOString();
  } catch {
    return undefined;
  }
}

function AuditLogPageContent() {
  const { t } = useI18n();
  const { localization } = useLocalization();
  const { allowed: canViewAuditLog, isLoading: permLoading } =
    usePermissionState("org:view_audit_log");
  const canUpdateOrg = useHasPermission("org:update");
  const {
    page,
    limit: pageSize,
    search,
    setSearch,
    setPage,
    setLimit: setPageSize,
    getParam,
    setParam,
    setParams,
  } = useTableParams({ defaultLimit: PAGE_SIZE });

  const selectedResource = getParam("resource", "");
  const selectedAction = getParam("action", "");
  const selectedActorId = getParam("actorId", "");
  const selectedTargetId = getParam("targetId", "");
  const rawRange = getParam("range", "all");
  const dateFrom = getParam("from", "");
  const dateTo = getParam("to", "");
  const selectedDateRange: AuditDateRangePreset =
    rawRange === "24h" ||
    rawRange === "7d" ||
    rawRange === "30d" ||
    rawRange === "custom"
      ? rawRange
      : "all";

  // Anchor cutoffs stably across renders; refresh whenever the selected range changes
  const [anchorNow, setAnchorNow] = useState(() => Date.now());
  const fromTimestamp = useMemo(() => {
    if (selectedDateRange === "custom") {
      return parseCustomDateBound(
        dateFrom,
        "00:00:00",
        localization.timezone,
        false,
      );
    }
    if (selectedDateRange === "all") return undefined;
    return new Date(
      anchorNow - DATE_PRESET_MS[selectedDateRange],
    ).toISOString();
  }, [selectedDateRange, anchorNow, dateFrom, localization.timezone]);
  const toTimestamp = useMemo(() => {
    if (selectedDateRange !== "custom" || !dateTo) return undefined;
    return parseCustomDateBound(
      dateTo,
      "23:59:59",
      localization.timezone,
      true,
    );
  }, [selectedDateRange, dateTo, localization.timezone]);

  const [inspectingLog, setInspectingLog] =
    useState<OrganizationAuditLogRecord | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isRetentionModalOpen, setIsRetentionModalOpen] = useState(false);

  const filterParams = useMemo(
    () => ({
      action: selectedAction || undefined,
      resource: selectedResource || undefined,
      actorId: selectedActorId || undefined,
      targetId: selectedTargetId || undefined,
      search: search.trim() || undefined,
      from: fromTimestamp,
      to: toTimestamp,
    }),
    [
      selectedAction,
      selectedResource,
      selectedActorId,
      selectedTargetId,
      search,
      fromTimestamp,
      toTimestamp,
    ],
  );

  const { data, isLoading, isError, error, refetch } = useAuditLogsQuery(
    canViewAuditLog
      ? {
          ...filterParams,
          limit: pageSize,
          offset: (page - 1) * pageSize,
        }
      : undefined,
    { enabled: canViewAuditLog },
  );

  const { data: actors = [] } = useAuditLogActorsQuery({
    enabled: canViewAuditLog,
  });

  const logs = useMemo(() => data?.data ?? [], [data?.data]);
  const total = data?.total ?? 0;

  const targetBannerLabel = useMemo(() => {
    if (!selectedTargetId) return undefined;
    const match = logs.find(
      (l) => l.targetId === selectedTargetId && Boolean(l.targetLabel),
    );
    return match?.targetLabel ?? undefined;
  }, [logs, selectedTargetId]);

  const handleExport = async (format: "csv" | "json") => {
    try {
      setIsExporting(true);
      const blob = await organizationsApi.exportAuditLogs(filterParams, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `audit-log-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(t("settings.auditLog.exportSuccess"));
    } catch (err) {
      toast.error(getApiErrorMessage(err, t, "settings.auditLog.exportError"));
    } finally {
      setIsExporting(false);
    }
  };

  if (permLoading) {
    return <LoadingSpinner />;
  }

  if (!canViewAuditLog) {
    return (
      <div className="w-full space-y-4 animate-in fade-in duration-200">
        <PageHeader title={t("settings.auditLog.title")} />
        <StatusState
          status="403"
          variant="card"
          actionLabel={t("common.dashboard")}
          actionHref="/dashboard"
        />
      </div>
    );
  }

  return (
    <div className="w-full space-y-4 animate-in fade-in duration-200">
      <PageHeader
        title={t("settings.auditLog.title")}
        actions={
          <>
            <div className="hidden lg:flex items-center gap-2">
              {canUpdateOrg && (
                <AppButton
                  type="button"
                  variant="outline"
                  icon={Settings2}
                  onClick={() => setIsRetentionModalOpen(true)}
                >
                  {t("settings.auditLog.retentionConfigureBtn")}
                </AppButton>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <AppButton
                    type="button"
                    variant="outline"
                    icon={Download}
                    pending={isExporting}
                    disabled={isExporting}
                  >
                    {t("settings.auditLog.exportButton")}
                  </AppButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => void handleExport("csv")}>
                    {t("settings.auditLog.exportCsv")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void handleExport("json")}>
                    {t("settings.auditLog.exportJson")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <MobileOverflowMenu
              visibility="always"
              className="lg:hidden"
              actions={[
                ...(canUpdateOrg
                  ? [
                      {
                        id: "configure-retention",
                        label: t("settings.auditLog.retentionConfigureBtn"),
                        icon: Settings2,
                        onSelect: () => setIsRetentionModalOpen(true),
                      },
                    ]
                  : []),
                {
                  id: "export-csv",
                  label: t("settings.auditLog.exportCsv"),
                  icon: Download,
                  disabled: isExporting,
                  onSelect: () => void handleExport("csv"),
                },
                {
                  id: "export-json",
                  label: t("settings.auditLog.exportJson"),
                  icon: Download,
                  disabled: isExporting,
                  onSelect: () => void handleExport("json"),
                },
              ]}
            />
          </>
        }
      />

      <AuditLogStatsBar
        isConfigOpen={isRetentionModalOpen}
        onConfigOpenChange={setIsRetentionModalOpen}
      />

      <AuditLogFilters
        searchInput={search}
        onSearchChange={setSearch}
        resource={selectedResource}
        onResourceChange={(nextRes) => {
          setParams(
            {
              resource: nextRes || null,
              ...(selectedAction ? { action: null } : {}),
            },
            true,
          );
        }}
        action={selectedAction}
        onActionChange={(nextAction) =>
          setParam("action", nextAction || null, true)
        }
        actorId={selectedActorId}
        onActorChange={(nextActor) =>
          setParam("actorId", nextActor || null, true)
        }
        dateRange={selectedDateRange}
        onDateRangeChange={(nextRange) => {
          setAnchorNow(Date.now());
          setParams(
            {
              range: nextRange === "all" ? null : nextRange,
              ...(nextRange !== "custom" ? { from: null, to: null } : {}),
            },
            true,
          );
        }}
        dateFrom={dateFrom}
        onDateFromChange={(nextFrom) =>
          setParam("from", nextFrom || null, true)
        }
        dateTo={dateTo}
        onDateToChange={(nextTo) => setParam("to", nextTo || null, true)}
        targetId={selectedTargetId}
        targetLabel={targetBannerLabel}
        onClearTargetId={() => setParam("targetId", null, true)}
        onResetAll={() => {
          setSearch("");
          setAnchorNow(Date.now());
          setParams(
            {
              resource: null,
              action: null,
              actorId: null,
              targetId: null,
              range: null,
              from: null,
              to: null,
              search: null,
            },
            true,
          );
        }}
        actors={actors}
      />

      {isLoading && logs.length === 0 && <LoadingSpinner />}

      {isError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-xs font-medium flex flex-col items-center gap-2.5 text-center"
        >
          <span>{getApiErrorMessage(error, t)}</span>
          {refetch && (
            <AppButton
              type="button"
              variant="outline"
              onClick={() => void refetch()}
            >
              {t("common.retry")}
            </AppButton>
          )}
        </div>
      )}

      {!(isLoading && logs.length === 0) && !isError && (
        <>
          {logs.length === 0 ? (
            <div className="rounded-xl border border-border bg-card text-card-foreground p-12 text-center shadow-xs space-y-2.5">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <History className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-semibold text-foreground">
                {t("settings.auditLog.emptyTitle")}
              </h2>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                {t("settings.auditLog.emptyDescription")}
              </p>
            </div>
          ) : selectedTargetId ? (
            <AuditLogEntityTimeline
              logs={logs}
              targetLabel={targetBannerLabel || selectedTargetId}
              total={total}
              page={page}
              pageSize={pageSize}
              onPageChange={(nextPage) => setPage(nextPage)}
              onPageSizeChange={(nextSize) => setPageSize(nextSize)}
              onInspect={(log) => setInspectingLog(log)}
              onClearTargetId={() => setParam("targetId", null, true)}
            />
          ) : (
            <AuditLogList
              logs={logs}
              total={total}
              page={page}
              pageSize={pageSize}
              onPageChange={(nextPage) => setPage(nextPage)}
              onPageSizeChange={(nextSize) => setPageSize(nextSize)}
              onInspect={(log) => setInspectingLog(log)}
            />
          )}
        </>
      )}

      <AuditLogDetailDrawer
        log={inspectingLog}
        onClose={() => setInspectingLog(null)}
        onViewEntityTimeline={(targetId) => {
          setParam("targetId", targetId, true);
        }}
      />
    </div>
  );
}

export default function AuditLogPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <AuditLogPageContent />
    </Suspense>
  );
}
