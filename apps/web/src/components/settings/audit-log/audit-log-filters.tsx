"use client";

import { useMemo } from "react";
import {
  Calendar,
  Filter,
  Layers,
  RotateCcw,
  User as UserIcon,
  X,
} from "lucide-react";
import { AUDIT_SYSTEM_ACTOR_FILTER } from "@haihire/shared";
import {
  SearchInput,
  AppButton,
  CustomSelect,
  type CustomSelectOption,
} from "@/components/shared";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers";
import { getUserDisplayName } from "@/lib/utils";
import type { AuditLogActorOption } from "@/lib/api";
import {
  getAuditActionOptions,
  getAuditResourceOptions,
} from "./audit-log-formatters";

export type AuditDateRangePreset = "all" | "24h" | "7d" | "30d" | "custom";

interface AuditLogFiltersProps {
  searchInput: string;
  onSearchChange: (value: string) => void;
  resource: string;
  onResourceChange: (value: string) => void;
  action: string;
  onActionChange: (value: string) => void;
  actorId: string;
  onActorChange: (value: string) => void;
  dateRange: AuditDateRangePreset;
  onDateRangeChange: (value: AuditDateRangePreset) => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  targetId: string;
  targetLabel?: string;
  onClearTargetId: () => void;
  onResetAll: () => void;
  actors: AuditLogActorOption[];
}

export function AuditLogFilters({
  searchInput,
  onSearchChange,
  resource,
  onResourceChange,
  action,
  onActionChange,
  actorId,
  onActorChange,
  dateRange,
  onDateRangeChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  targetId,
  targetLabel,
  onClearTargetId,
  onResetAll,
  actors,
}: AuditLogFiltersProps) {
  const { t } = useI18n();
  const { localization } = useLocalization();

  const resourceOptions = useMemo(() => getAuditResourceOptions(t), [t]);
  const actionOptions = useMemo(
    () => getAuditActionOptions(resource, t),
    [resource, t],
  );
  const actorOptions = useMemo<CustomSelectOption<string>[]>(() => {
    const items: CustomSelectOption<string>[] = [
      { value: "", label: t("settings.auditLog.filterAllActors") },
      {
        value: AUDIT_SYSTEM_ACTOR_FILTER,
        label: t("settings.auditLog.systemActor"),
      },
    ];
    for (const actor of actors) {
      const displayName = getUserDisplayName(actor, localization);
      items.push({
        value: actor.id,
        label: actor.email ? `${displayName} (${actor.email})` : displayName,
      });
    }
    return items;
  }, [actors, localization, t]);

  const dateRangeOptions = useMemo<CustomSelectOption<AuditDateRangePreset>[]>(
    () => [
      { value: "all", label: t("settings.auditLog.dateRangeAll") },
      { value: "24h", label: t("settings.auditLog.dateRange24h") },
      { value: "7d", label: t("settings.auditLog.dateRange7d") },
      { value: "30d", label: t("settings.auditLog.dateRange30d") },
      { value: "custom", label: t("settings.auditLog.dateRangeCustom") },
    ],
    [t],
  );

  const hasActiveFilter = Boolean(
    searchInput.trim() ||
    resource ||
    action ||
    actorId ||
    targetId ||
    dateRange !== "all" ||
    dateFrom ||
    dateTo,
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-col xl:flex-row xl:items-center gap-2.5">
        <div className="w-full xl:w-72 shrink-0">
          <SearchInput
            value={searchInput}
            onChange={onSearchChange}
            placeholder={t("settings.auditLog.searchPlaceholder")}
            aria-label={t("settings.auditLog.searchPlaceholder")}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 flex-1">
          <CustomSelect
            aria-label={t("settings.auditLog.filterResource")}
            icon={Layers}
            value={resource}
            onChange={onResourceChange}
            options={resourceOptions}
            className="w-full"
          />

          <CustomSelect
            aria-label={t("settings.auditLog.filterAction")}
            icon={Filter}
            value={action}
            onChange={onActionChange}
            options={actionOptions}
            className="w-full"
          />

          <CustomSelect
            aria-label={t("settings.auditLog.filterActor")}
            icon={UserIcon}
            value={actorId}
            onChange={onActorChange}
            options={actorOptions}
            className="w-full"
          />

          <CustomSelect
            aria-label={t("settings.auditLog.filterDateRange")}
            icon={Calendar}
            value={dateRange}
            onChange={(val) => onDateRangeChange(val as AuditDateRangePreset)}
            options={dateRangeOptions}
            className="w-full"
          />
        </div>

        {hasActiveFilter && (
          <AppButton
            type="button"
            variant="ghost"
            icon={RotateCcw}
            onClick={onResetAll}
            className="shrink-0 self-end xl:self-auto text-muted-foreground hover:text-foreground"
          >
            {t("settings.auditLog.resetFilters")}
          </AppButton>
        )}
      </div>

      {dateRange === "custom" && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <label
              htmlFor="audit-date-from"
              className="text-xs font-medium text-muted-foreground whitespace-nowrap"
            >
              {t("settings.auditLog.dateFrom")}
            </label>
            <Input
              id="audit-date-from"
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => onDateFromChange(e.target.value)}
              className="w-auto"
            />
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor="audit-date-to"
              className="text-xs font-medium text-muted-foreground whitespace-nowrap"
            >
              {t("settings.auditLog.dateTo")}
            </label>
            <Input
              id="audit-date-to"
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => onDateToChange(e.target.value)}
              className="w-auto"
            />
          </div>
        </div>
      )}

      {targetId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
          <span className="font-medium text-foreground min-w-0 break-words">
            {t("settings.auditLog.targetTimelineBanner", {
              target: targetLabel || targetId,
            })}
          </span>
          <AppButton
            type="button"
            variant="ghost"
            size="xs"
            icon={X}
            onClick={onClearTargetId}
            className="ml-auto shrink-0"
          >
            {t("settings.auditLog.clearTargetTimeline")}
          </AppButton>
        </div>
      )}
    </div>
  );
}
