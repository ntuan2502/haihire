"use client";

import { useLocalization } from "@/components/providers";
import { useIsMobile } from "@/hooks/use-mobile";
import { useI18n } from "@/i18n";
import { formatDateTime } from "@/lib/utils";
import type { WebhookSettingResponse } from "@haihire/shared";
import {
  Trash2,
  Pencil,
  Send,
  Webhook,
  CheckCircle2,
  PauseCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AppButton, DataTableCard, LoadingSpinner } from "@/components/shared";

export interface WebhookSettingsTableProps {
  webhookSettings: WebhookSettingResponse[];
  isLoading: boolean;
  isAdmin: boolean;
  onOpenEdit: (setting: WebhookSettingResponse) => void;
  onDelete: (id: string) => void;
  onTest: (setting: WebhookSettingResponse) => void;
  isTesting: boolean;
}

export function WebhookSettingsTable({
  webhookSettings,
  isLoading,
  isAdmin,
  onOpenEdit,
  onDelete,
  onTest,
  isTesting,
}: WebhookSettingsTableProps) {
  const { t } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const isMobile = useIsMobile();

  const renderStatusBadge = (isEnabled: boolean) =>
    isEnabled ? (
      <Badge
        variant="outline"
        className="border-emerald-300 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800 flex items-center gap-1 w-fit shrink-0"
      >
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        {t("common.active")}
      </Badge>
    ) : (
      <Badge
        variant="outline"
        className="border-border text-muted-foreground bg-muted/50 flex items-center gap-1 w-fit shrink-0"
      >
        <PauseCircle className="h-3 w-3" aria-hidden="true" />
        {t("settings.integrations.webhooks.disabled")}
      </Badge>
    );

  const renderRowActions = (item: WebhookSettingResponse) =>
    isAdmin ? (
      <div className="inline-flex items-center gap-1 shrink-0">
        <AppButton
          variant="ghost"
          size="icon-sm"
          onClick={() => onTest(item)}
          title={t("settings.integrations.webhooks.modal.testButton")}
          aria-label={t("settings.integrations.webhooks.modal.testButton")}
          disabled={isTesting}
          className="text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
        </AppButton>
        <AppButton
          variant="ghost"
          size="icon-sm"
          onClick={() => onOpenEdit(item)}
          title={t("common.edit")}
          aria-label={t("common.edit")}
          className="text-muted-foreground hover:text-foreground"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </AppButton>
        <AppButton
          variant="ghost"
          size="icon-sm"
          onClick={() => onDelete(item.id)}
          title={t("common.delete")}
          aria-label={t("common.delete")}
          className="text-destructive hover:text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </AppButton>
      </div>
    ) : null;

  if (isMobile && !isLoading && webhookSettings.length > 0) {
    return (
      <div className="space-y-2.5">
        {webhookSettings.map((item) => (
          <article
            key={item.id}
            className="rounded-xl border border-border bg-card p-3.5 shadow-xs space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-medium text-foreground">
                  {t(
                    `settings.integrations.webhooks.eventTypes.${item.eventType}`,
                  )}
                </p>
                <p className="text-xs text-muted-foreground font-mono break-all">
                  {item.webhookUrl}
                </p>
              </div>
              {renderStatusBadge(item.isEnabled)}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-border/60">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-secondary text-secondary-foreground">
                  {t(
                    `settings.integrations.webhooks.providers.${item.provider}`,
                  )}
                </span>
                <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                  {formatDateTime(
                    item.updatedAt,
                    isConfigured ? localization : undefined,
                  )}
                </span>
              </div>
              {renderRowActions(item)}
            </div>
          </article>
        ))}
      </div>
    );
  }

  return (
    <DataTableCard>
      {isLoading ? (
        <LoadingSpinner />
      ) : webhookSettings.length === 0 ? (
        <div className="text-center py-12 px-4 space-y-3">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <Webhook className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {t("settings.integrations.webhooks.emptyState")}
          </p>
        </div>
      ) : (
        <Table className="min-w-[620px]">
          <TableHeader>
            <TableRow>
              <TableHead className="py-3">
                {t("settings.integrations.webhooks.table.eventType")}
              </TableHead>
              <TableHead className="py-3">
                {t("settings.integrations.webhooks.table.provider")}
              </TableHead>
              <TableHead className="py-3">{t("common.status")}</TableHead>
              <TableHead className="py-3">
                {t("settings.integrations.webhooks.table.lastUpdated")}
              </TableHead>
              <TableHead className="py-3 text-right">
                {t("common.actions")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {webhookSettings.map((item) => (
              <TableRow key={item.id} className="hover:bg-muted/40">
                <TableCell className="py-3.5 px-4 font-medium text-foreground">
                  <div className="flex flex-col min-w-0">
                    <span>
                      {t(
                        `settings.integrations.webhooks.eventTypes.${item.eventType}`,
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground font-mono truncate max-w-xs mt-0.5">
                      {item.webhookUrl}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="py-3.5 px-4 whitespace-nowrap">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-secondary text-secondary-foreground">
                    {t(
                      `settings.integrations.webhooks.providers.${item.provider}`,
                    )}
                  </span>
                </TableCell>
                <TableCell className="py-3.5 px-4 whitespace-nowrap">
                  {renderStatusBadge(item.isEnabled)}
                </TableCell>
                <TableCell className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                  {formatDateTime(
                    item.updatedAt,
                    isConfigured ? localization : undefined,
                  )}
                </TableCell>
                <TableCell className="py-3.5 px-4 text-right whitespace-nowrap">
                  {renderRowActions(item)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </DataTableCard>
  );
}
