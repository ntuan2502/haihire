"use client";

import { useState } from "react";
import { useI18n } from "@/i18n";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  SOFT_DELETE_RECOVERY_DAYS,
  type TrackingLinkItem,
  type PaginatedResult,
} from "@haihire/shared";
import { ChannelBadge } from "../channel-badge";
import { buildTrackingLinkPath, buildTrackingLinkUrl } from "../sourcing-utils";
import {
  Copy,
  Check,
  Power,
  Trash2,
  ExternalLink,
  Link2,
  Pencil,
  Briefcase,
} from "lucide-react";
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
  ConfirmDestructiveModal,
  DataTableCard,
  LoadingSpinner,
  Pagination,
} from "@/components/shared";
import Link from "next/link";

interface TrackingLinksTabProps {
  data?: PaginatedResult<TrackingLinkItem>;
  isLoading?: boolean;
  page: number;
  pageSize?: number;
  onPageChange: (newPage: number) => void;
  onPageSizeChange?: (newPageSize: number) => void;
  orgSlug: string;
  onToggleStatus?: (id: string, currentActive: boolean) => Promise<void> | void;
  onDeleteLink?: (id: string) => Promise<void> | void;
  onEditLink?: (link: TrackingLinkItem) => void;
}

function LinkStatusPill({
  isActive,
  label,
}: {
  isActive: boolean;
  label: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
        isActive
          ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80"
          : "bg-secondary text-muted-foreground border-border"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isActive ? "bg-emerald-500" : "bg-muted-foreground"
        }`}
      />
      <span>{label}</span>
    </span>
  );
}

export function TrackingLinksTab({
  data,
  isLoading,
  page,
  pageSize = 20,
  onPageChange,
  onPageSizeChange,
  orgSlug,
  onToggleStatus,
  onDeleteLink,
  onEditLink,
}: TrackingLinksTabProps) {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const { copiedKey: copiedId, copy } = useCopyToClipboard({
    errorMessage: t("sourcing.links.copyError"),
  });
  const [linkToDelete, setLinkToDelete] = useState<TrackingLinkItem | null>(
    null,
  );
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const handleCopyLink = (link: TrackingLinkItem) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = buildTrackingLinkUrl(origin, orgSlug, link);
    void copy(url, link.id);
  };

  const links = data?.data ?? [];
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
        itemLabel={t("sourcing.tabs.trackingLinks").toLowerCase()}
      />
    ) : undefined;

  const renderRowActions = (link: TrackingLinkItem, compactCopy: boolean) => {
    const isCopied = copiedId === link.id;
    const careerPath = buildTrackingLinkPath(orgSlug, link);

    return (
      <div className="flex items-center justify-end gap-1">
        <AppButton
          type="button"
          size={compactCopy ? "icon-sm" : "sm"}
          variant="ghost"
          onClick={() => handleCopyLink(link)}
          aria-label={
            isCopied
              ? t("sourcing.links.linkCopied")
              : t("sourcing.links.copyLink")
          }
          title={
            isCopied
              ? t("sourcing.links.linkCopied")
              : t("sourcing.links.copyLink")
          }
          className={
            isCopied
              ? "text-emerald-600 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-400"
              : "text-muted-foreground hover:text-primary"
          }
        >
          {isCopied ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {!compactCopy && (
                <span className="text-[11px] font-semibold">
                  {t("common.copied")}
                </span>
              )}
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              {!compactCopy && (
                <span className="text-[11px] font-semibold">
                  {t("common.copy")}
                </span>
              )}
            </>
          )}
        </AppButton>

        <AppButton
          href={careerPath}
          target="_blank"
          rel="noopener noreferrer"
          prefetch={false}
          variant="ghost"
          size="icon-sm"
          icon={ExternalLink}
          className="text-muted-foreground hover:text-foreground"
          title={t("sourcing.modal.previewLabel")}
          aria-label={t("sourcing.modal.previewLabel")}
        />

        {onEditLink && (
          <AppButton
            type="button"
            size="icon-sm"
            variant="ghost"
            icon={Pencil}
            onClick={() => onEditLink(link)}
            className="text-muted-foreground hover:text-foreground"
            title={t("common.edit")}
            aria-label={t("common.edit")}
          />
        )}

        {onToggleStatus && (
          <AppButton
            type="button"
            size="icon-sm"
            variant="ghost"
            icon={Power}
            onClick={() => onToggleStatus(link.id, link.isActive)}
            className="text-muted-foreground hover:text-foreground"
            title={t("sourcing.links.toggleStatus")}
            aria-label={t("sourcing.links.toggleStatus")}
          />
        )}

        {onDeleteLink && (
          <AppButton
            type="button"
            size="icon-sm"
            variant="ghost"
            icon={Trash2}
            onClick={() => {
              setLinkToDelete(link);
              setIsDeleteModalOpen(true);
            }}
            aria-label={t("common.delete")}
            title={t("common.delete")}
            className="hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
          />
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <DataTableCard footer={footer}>
        {isLoading ? (
          <LoadingSpinner />
        ) : links.length === 0 ? (
          <div className="px-6 py-12 sm:p-16 text-center flex flex-col items-center justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-4">
              <Link2 className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-foreground">
              {t("sourcing.links.emptyTitle")}
            </h3>
            <p className="text-xs text-muted-foreground max-w-sm mt-1">
              {t("sourcing.links.emptyDesc")}
            </p>
          </div>
        ) : isMobile ? (
          <div className="divide-y divide-border">
            {links.map((link) => {
              const jobLabel =
                link.jobTitle || t("sourcing.modal.allJobsOption");
              const statusLabel = link.isActive
                ? t("common.active")
                : t("common.inactive");

              return (
                <div key={link.id} className="p-4 space-y-3">
                  <div className="min-w-0 space-y-0.5">
                    <Link
                      href={`/source-tracking/${link.id}`}
                      className="text-sm font-bold leading-snug text-foreground hover:text-primary transition-colors block break-words"
                    >
                      {link.name}
                    </Link>
                    <p className="text-[11px] font-mono text-muted-foreground break-all">
                      ?ref={link.token}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <ChannelBadge
                      channel={link.source}
                      customLabel={link.customSource}
                      size="sm"
                    />
                    <LinkStatusPill
                      isActive={link.isActive}
                      label={statusLabel}
                    />
                  </div>

                  <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <Briefcase
                      className="h-3.5 w-3.5 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 break-words leading-snug">
                      {jobLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs">
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        {t("sourcing.links.clicks")}
                      </p>
                      <p className="font-bold text-foreground tabular-nums">
                        {link.clicksCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        {t("sourcing.links.apps")}
                      </p>
                      <p className="font-bold text-foreground tabular-nums">
                        {link.applicationsCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        {t("sourcing.links.cvr")}
                      </p>
                      <p className="font-bold text-primary tabular-nums">
                        {link.conversionRate}%
                      </p>
                    </div>
                  </div>

                  <div className="pt-1 border-t border-border/60 flex items-center justify-end">
                    {renderRowActions(link, false)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <Table className="min-w-[820px]">
            <TableHeader>
              <TableRow>
                <TableHead className="px-5">
                  {t("sourcing.links.name")}
                </TableHead>
                <TableHead>{t("sourcing.links.source")}</TableHead>
                <TableHead>{t("sourcing.links.job")}</TableHead>
                <TableHead className="text-center">
                  {t("sourcing.links.clicks")}
                </TableHead>
                <TableHead className="text-center">
                  {t("sourcing.links.apps")}
                </TableHead>
                <TableHead className="text-center">
                  {t("sourcing.links.cvr")}
                </TableHead>
                <TableHead className="text-center">
                  {t("common.status")}
                </TableHead>
                <TableHead className="px-5 text-right">
                  {t("common.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="font-medium">
              {links.map((link) => {
                const jobLabel =
                  link.jobTitle || t("sourcing.modal.allJobsOption");
                const statusLabel = link.isActive
                  ? t("common.active")
                  : t("common.inactive");

                return (
                  <TableRow key={link.id}>
                    <TableCell className="py-3.5 px-5 max-w-[240px]">
                      <div className="space-y-0.5 min-w-0">
                        <Link
                          href={`/source-tracking/${link.id}`}
                          className="font-bold text-foreground hover:text-primary transition-colors block truncate"
                          title={link.name}
                        >
                          {link.name}
                        </Link>
                        <p
                          className="text-[11px] font-mono text-muted-foreground truncate"
                          title={link.token}
                        >
                          ?ref={link.token}
                        </p>
                      </div>
                    </TableCell>

                    <TableCell className="py-3.5 px-4">
                      <ChannelBadge
                        channel={link.source}
                        customLabel={link.customSource}
                        size="sm"
                      />
                    </TableCell>

                    <TableCell className="py-3.5 px-4 max-w-[200px] text-muted-foreground">
                      <span className="block truncate" title={jobLabel}>
                        {jobLabel}
                      </span>
                    </TableCell>

                    <TableCell className="py-3.5 px-4 text-center font-bold text-foreground tabular-nums">
                      {link.clicksCount}
                    </TableCell>

                    <TableCell className="py-3.5 px-4 text-center font-bold text-foreground tabular-nums">
                      {link.applicationsCount}
                    </TableCell>

                    <TableCell className="py-3.5 px-4 text-center font-bold text-primary tabular-nums">
                      {link.conversionRate}%
                    </TableCell>

                    <TableCell className="py-3.5 px-4 text-center">
                      <LinkStatusPill
                        isActive={link.isActive}
                        label={statusLabel}
                      />
                    </TableCell>

                    <TableCell className="py-3.5 px-5 text-right">
                      {renderRowActions(link, true)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </DataTableCard>

      <ConfirmDestructiveModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={async () => {
          if (!linkToDelete || !onDeleteLink) return;
          setIsConfirmingDelete(true);
          try {
            await onDeleteLink(linkToDelete.id);
            setIsDeleteModalOpen(false);
          } finally {
            setIsConfirmingDelete(false);
          }
        }}
        title={t("sourcing.links.deleteTitle")}
        description={t("sourcing.links.deleteConfirm", {
          days: SOFT_DELETE_RECOVERY_DAYS,
        })}
        notice={
          linkToDelete ? (
            <div className="flex flex-col gap-0.5 text-xs">
              <span className="font-semibold text-foreground break-words">
                {linkToDelete.name}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground break-all">
                {linkToDelete.token}
              </span>
            </div>
          ) : undefined
        }
        confirmButtonLabel={t("common.delete")}
        cancelButtonLabel={t("common.cancel")}
        isLoading={isConfirmingDelete}
        variant="danger"
      />
    </div>
  );
}
