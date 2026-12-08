"use client";

import { useI18n } from "@/i18n";
import type { TrackingLinkItem, TimeRangeFilter } from "@haihire/shared";
import { ChannelBadge } from "../channel-badge";
import { TimeRangeSelect } from "../time-range-select";
import { AppButton, MobileOverflowMenu } from "@/components/shared";
import {
  ArrowLeft,
  Calendar,
  Briefcase,
  Pencil,
  Copy,
  Check,
} from "lucide-react";
import Link from "next/link";
import { formatDate } from "@/lib/utils";

interface LinkHeaderProps {
  link: TrackingLinkItem;
  timeRange: TimeRangeFilter;
  onTimeRangeChange: (range: TimeRangeFilter) => void;
  onOpenEdit?: () => void;
  onCopyUrl?: () => void;
  isCopied?: boolean;
}

export function LinkHeader({
  link,
  timeRange,
  onTimeRangeChange,
  onOpenEdit,
  onCopyUrl,
  isCopied = false,
}: LinkHeaderProps) {
  const { t } = useI18n();

  const overflowActions = [
    ...(onOpenEdit
      ? [
          {
            id: "edit",
            label: t("common.edit"),
            icon: Pencil,
            onSelect: onOpenEdit,
          },
        ]
      : []),
    ...(onCopyUrl
      ? [
          {
            id: "copy-url",
            label: isCopied
              ? t("common.copied")
              : t("sourcing.details.copyUrl"),
            icon: isCopied ? Check : Copy,
            onSelect: onCopyUrl,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div>
        <Link
          href="/source-tracking"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("sourcing.details.backToTracking")}</span>
        </Link>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight break-words min-w-0">
              {link.name}
            </h1>
            <ChannelBadge
              channel={link.source}
              customLabel={link.customSource}
              size="sm"
            />
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border shrink-0 ${
                link.isActive
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80"
                  : "bg-secondary text-muted-foreground border-border"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  link.isActive ? "bg-emerald-500" : "bg-muted-foreground"
                }`}
              />
              {link.isActive ? t("common.active") : t("common.inactive")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-muted-foreground">
            <div className="flex items-start gap-1.5 min-w-0">
              <Briefcase
                className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="break-words">
                {link.jobTitle || t("sourcing.details.allJobs")}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Calendar
                className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span>
                {t("sourcing.details.createdOn", {
                  date: formatDate(link.createdAt),
                })}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3 shrink-0">
          <TimeRangeSelect
            id="link-detail-time-range"
            value={timeRange}
            onChange={onTimeRangeChange}
            className="w-36 shrink-0"
          />

          {(onOpenEdit || onCopyUrl) && (
            <div className="hidden sm:flex items-center gap-2">
              {onOpenEdit && (
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={Pencil}
                  onClick={onOpenEdit}
                >
                  {t("common.edit")}
                </AppButton>
              )}

              {onCopyUrl && (
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onCopyUrl}
                >
                  {isCopied ? (
                    <>
                      <Check
                        className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {t("common.copied")}
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy
                        className="h-3.5 w-3.5 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span>{t("sourcing.details.copyUrl")}</span>
                    </>
                  )}
                </AppButton>
              )}
            </div>
          )}

          {overflowActions.length > 0 && (
            <MobileOverflowMenu size="sm" actions={overflowActions} />
          )}
        </div>
      </div>
    </div>
  );
}
