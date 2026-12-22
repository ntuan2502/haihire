"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Info, RotateCcw, Trash2, User } from "lucide-react";
import {
  PERMANENT_PURGE_HOUR_LABEL,
  SOFT_DELETE_RECOVERY_DAYS,
  TRASH_ENTITY_TYPES,
  TRASH_EXPIRING_SOON_DAYS,
  type TrashEntityType,
  type TrashItem,
} from "@haihire/shared";
import { SettingsCard } from "@/components/settings/settings-card";
import { useLocalization } from "@/components/providers";
import { useAuth } from "@/context/auth-context";
import {
  AppButton,
  ConfirmDestructiveModal,
  CustomSelect,
  DEFAULT_PAGE_SIZE,
  LoadingSpinner,
  PageHeader,
  Pagination,
  StageBadge,
  StatusState,
  StatusBadge,
} from "@/components/shared";
import {
  InterviewDateTime,
  InterviewFormatBadge,
  InterviewRoundBadge,
} from "@/components/interviews/shared";
import {
  usePermanentDeleteTrashItemMutation,
  useRestoreTrashItemMutation,
  useTrashItems,
} from "@/hooks/use-queries";
import { useI18n, type TranslationKey } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import { formatDateTime } from "@/lib/utils";

const ENTITY_TYPE_LABELS: Record<TrashEntityType, TranslationKey> = {
  job: "settings.trash.types.job",
  candidate: "settings.trash.types.candidate",
  application: "settings.trash.types.application",
  interview: "settings.trash.types.interview",
  tracking_link: "settings.trash.types.tracking_link",
};

const PARENT_TYPE_LABELS: Record<
  "job" | "candidate" | "application",
  TranslationKey
> = {
  job: "settings.trash.types.job",
  candidate: "settings.trash.types.candidate",
  application: "settings.trash.types.application",
};

export default function TrashSettingsPage() {
  const { t } = useI18n();
  const { localization } = useLocalization();
  const { user, isOwner } = useAuth();
  const canPermanentDelete = Boolean(isOwner || user?.role === "ADMIN");
  const [selectedType, setSelectedType] = useState<"all" | TrashEntityType>(
    "all",
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [restoringKey, setRestoringKey] = useState<string | null>(null);
  const [itemToPurge, setItemToPurge] = useState<TrashItem | null>(null);

  const { data, isLoading, isError, isPlaceholderData } = useTrashItems(
    selectedType,
    { page, limit: pageSize },
  );
  const restoreMutation = useRestoreTrashItemMutation();
  const permanentDeleteMutation = usePermanentDeleteTrashItemMutation();

  const serverTotalItems =
    data?.total ??
    (selectedType === "all"
      ? (data?.allowedTypes ?? []).reduce(
          (sum, type) => sum + (data?.counts?.[type] ?? 0),
          0,
        )
      : (data?.counts?.[selectedType] ?? data?.items?.length ?? 0));
  const serverTotalPages =
    data?.totalPages ?? Math.max(1, Math.ceil(serverTotalItems / pageSize));

  useEffect(() => {
    if (!data || isPlaceholderData) return;
    if (page > serverTotalPages) {
      setPage(Math.max(1, serverTotalPages));
    }
  }, [data, isPlaceholderData, page, serverTotalPages]);

  const handleTypeChange = (nextType: "all" | TrashEntityType) => {
    setSelectedType(nextType);
    setPage(1);
  };

  const handleRestore = async (item: TrashItem) => {
    const key = `${item.entityType}:${item.id}`;
    setRestoringKey(key);
    try {
      await restoreMutation.mutateAsync({
        entityType: item.entityType,
        id: item.id,
      });
      if ((data?.items?.length ?? 0) === 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      }
      toast.success(t("settings.trash.restoreSuccess", { title: item.title }));
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, t, "settings.trash.restoreError"));
    } finally {
      setRestoringKey((prev) => (prev === key ? null : prev));
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!itemToPurge) return;
    const target = itemToPurge;
    try {
      await permanentDeleteMutation.mutateAsync({
        entityType: target.entityType,
        id: target.id,
      });
      if ((data?.items?.length ?? 0) === 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      }
      setItemToPurge(null);
      toast.success(
        t("settings.trash.permanentDeleteSuccess", { title: target.title }),
      );
    } catch (err: unknown) {
      toast.error(
        getApiErrorMessage(err, t, "settings.trash.permanentDeleteError"),
      );
    }
  };

  if (isLoading && !data) {
    return <LoadingSpinner />;
  }

  const allowedTypes = data?.allowedTypes ?? [];
  if (data && allowedTypes.length === 0) {
    return (
      <div className="w-full min-w-0 space-y-4 animate-in fade-in duration-200">
        <PageHeader title={t("settings.trash.title")} />
        <StatusState
          status="403"
          variant="card"
          title={t("settings.trash.noAccessTitle")}
          description={t("settings.trash.noAccessDesc")}
          actionLabel={t("common.dashboard")}
          actionHref="/dashboard"
        />
      </div>
    );
  }

  const counts = data?.counts;
  const totalCount = counts
    ? allowedTypes.reduce((sum, type) => sum + (counts[type] ?? 0), 0)
    : 0;
  const items = data?.items ?? [];
  const visibleTabs = TRASH_ENTITY_TYPES.filter((type) =>
    allowedTypes.includes(type),
  );

  return (
    <div
      data-testid="trash-page"
      className="w-full min-w-0 space-y-4 animate-in fade-in duration-200"
    >
      <PageHeader title={t("settings.trash.title")} badge={totalCount} />

      <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
          aria-hidden="true"
        />
        <span>
          {t("settings.trash.retentionNotice", {
            days: SOFT_DELETE_RECOVERY_DAYS,
            hour: PERMANENT_PURGE_HOUR_LABEL,
          })}
        </span>
      </div>

      {visibleTabs.length > 0 && (
        <div className="flex justify-end sm:justify-start">
          <CustomSelect<TrashEntityType | "all">
            id="trash-entity-type-filter"
            size="sm"
            aria-label={t("settings.trash.title")}
            value={selectedType}
            onChange={(val) => handleTypeChange(val)}
            options={[
              {
                value: "all",
                label: `${t("settings.trash.filterAll")} (${totalCount})`,
              },
              ...visibleTabs.map((type) => ({
                value: type,
                label: `${t(ENTITY_TYPE_LABELS[type])} (${counts?.[type] ?? 0})`,
              })),
            ]}
            className="w-full sm:w-64"
          />
        </div>
      )}

      {isPlaceholderData ? (
        <LoadingSpinner />
      ) : isError ? (
        <SettingsCard className="flex items-center gap-2.5 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t("settings.trash.loadError")}</span>
        </SettingsCard>
      ) : items.length === 0 ? (
        <SettingsCard className="flex flex-col items-center justify-center py-12 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-muted/60 text-muted-foreground">
            <Trash2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-foreground">
            {t("settings.trash.emptyTitle")}
          </h2>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            {t("settings.trash.emptyDesc", {
              days: SOFT_DELETE_RECOVERY_DAYS,
            })}
          </p>
        </SettingsCard>
      ) : (
        <div className="space-y-4">
          <SettingsCard className="divide-y divide-border p-0 sm:p-0">
            {items.map((item) => {
              const itemKey = `${item.entityType}:${item.id}`;
              const isRestoring = restoringKey === itemKey;
              const isBlocked = Boolean(item.blockedByParent);
              const blockedMessage = item.blockedByParent
                ? t("settings.trash.blockedByParent", {
                    parentType: t(
                      PARENT_TYPE_LABELS[item.blockedByParent.type],
                    ),
                    parentLabel: item.blockedByParent.label,
                  })
                : null;

              return (
                <div
                  key={itemKey}
                  data-testid={`trash-item-${item.id}`}
                  className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between sm:px-6"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge variant="secondary" className="text-xs">
                        {t(ENTITY_TYPE_LABELS[item.entityType])}
                      </StatusBadge>
                      {item.daysRemaining <= TRASH_EXPIRING_SOON_DAYS ? (
                        <StatusBadge
                          variant="destructive"
                          className="text-xs tabular-nums"
                        >
                          {t("settings.trash.daysRemaining", {
                            days: item.daysRemaining,
                          })}
                        </StatusBadge>
                      ) : (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {t("settings.trash.daysRemaining", {
                            days: item.daysRemaining,
                          })}
                        </span>
                      )}
                    </div>

                    <p className="break-words lg:truncate text-sm font-semibold text-foreground">
                      {item.title}
                    </p>

                    {item.entityType === "interview" && item.interviewMeta ? (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <InterviewRoundBadge interview={item.interviewMeta} />
                        {item.interviewMeta.scheduledAt && (
                          <InterviewDateTime
                            scheduledAt={item.interviewMeta.scheduledAt}
                          />
                        )}
                        <InterviewFormatBadge
                          interview={item.interviewMeta}
                          interactive={false}
                        />
                        {item.interviewMeta.interviewer && (
                          <span className="inline-flex max-w-full items-center gap-1 text-xs text-muted-foreground min-w-0">
                            <User
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="break-words lg:truncate">
                              {item.interviewMeta.interviewer}
                            </span>
                          </span>
                        )}
                      </div>
                    ) : item.entityType === "application" && item.subtitle ? (
                      <div className="pt-0.5">
                        <StageBadge stage={item.subtitle} />
                      </div>
                    ) : (
                      item.subtitle && (
                        <p className="break-words lg:truncate text-xs text-muted-foreground">
                          {item.subtitle}
                        </p>
                      )
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="tabular-nums">
                        {t("settings.trash.deletedAt", {
                          date: formatDateTime(item.deletedAt, localization),
                        })}
                      </span>
                      {item.deletedByName && (
                        <span>
                          {t("settings.trash.deletedBy", {
                            name: item.deletedByName,
                          })}
                        </span>
                      )}
                    </div>

                    {blockedMessage && (
                      <div className="mt-1 inline-flex max-w-full items-start sm:items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                        <AlertCircle
                          className="mt-0.5 sm:mt-0 h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 break-words">
                          {blockedMessage}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-border/60 lg:border-t-0 lg:pt-0 shrink-0">
                    <AppButton
                      type="button"
                      variant="outline"
                      icon={RotateCcw}
                      disabled={
                        isBlocked ||
                        restoreMutation.isPending ||
                        permanentDeleteMutation.isPending
                      }
                      pending={isRestoring}
                      title={blockedMessage ?? undefined}
                      onClick={() => void handleRestore(item)}
                    >
                      {isRestoring
                        ? t("settings.trash.restoring")
                        : t("settings.trash.restoreButton")}
                    </AppButton>
                    {canPermanentDelete && (
                      <AppButton
                        type="button"
                        variant="destructive"
                        icon={Trash2}
                        disabled={
                          restoreMutation.isPending ||
                          permanentDeleteMutation.isPending
                        }
                        onClick={() => setItemToPurge(item)}
                      >
                        {t("settings.trash.permanentDeleteButton")}
                      </AppButton>
                    )}
                  </div>
                </div>
              );
            })}
          </SettingsCard>

          <Pagination
            currentPage={data?.page ?? page}
            totalPages={
              data?.totalPages ??
              Math.max(
                1,
                Math.ceil(
                  (data?.total ??
                    (selectedType === "all"
                      ? totalCount
                      : (counts?.[selectedType] ?? items.length))) / pageSize,
                ),
              )
            }
            totalItems={
              data?.total ??
              (selectedType === "all"
                ? totalCount
                : (counts?.[selectedType] ?? items.length))
            }
            pageSize={data?.limit ?? pageSize}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>
      )}

      <ConfirmDestructiveModal
        isOpen={Boolean(itemToPurge)}
        onClose={() => setItemToPurge(null)}
        onConfirm={handleConfirmPermanentDelete}
        title={t("settings.trash.permanentDeleteTitle")}
        description={t("settings.trash.permanentDeleteDesc", {
          title: itemToPurge?.title ?? "",
        })}
        notice={t("settings.trash.permanentDeleteNotice", {
          days: SOFT_DELETE_RECOVERY_DAYS,
        })}
        confirmButtonLabel={t("settings.trash.permanentDeleteConfirm")}
        cancelButtonLabel={t("common.cancel")}
        isLoading={permanentDeleteMutation.isPending}
        variant="danger"
      />
    </div>
  );
}
