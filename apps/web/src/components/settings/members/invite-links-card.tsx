"use client";

import { SettingsCard } from "@/components/settings/settings-card";
import {
  AppButton,
  CustomSelect,
  type CustomSelectOption,
  LoadingSpinner,
  UserAvatar,
} from "@/components/shared";
import { useState } from "react";
import { Role } from "@haihire/shared";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { Badge } from "@/components/ui/badge";
import { Link2, Plus, X, Shield, Copy, Check, Trash2 } from "lucide-react";
import { useI18n } from "@/i18n";
import { toast } from "@/lib/toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { getOrgRoleLabel, getOrgRoleOptions } from "@/lib/roles";
import { useCreateInviteLinkMutation } from "@/hooks/use-queries";
import { useLocalization } from "@/components/providers";
import { formatDate } from "@/lib/utils";
import type { InviteLink } from "@/types";
import {
  formatInviteExpiry,
  resolveDerivedInviteStatus,
} from "./invite-format";

interface InviteLinksCardProps {
  canEdit: boolean;
  roleOptions?: CustomSelectOption<Role>[];
  getRoleLabel?: (role: string) => string;
  serverInviteLinks: InviteLink[];
  isLoading?: boolean;
  refetchLinks: () => void;
  onRevokeClick: (linkId: string) => void;
  onViewUsagesClick?: (link: InviteLink) => void;
  revokingId: string | null;
  onError: (msg: string) => void;
  displayHost: string;
  mountedTime: number;
}

export function InviteLinksCard({
  canEdit,
  roleOptions,
  getRoleLabel,
  serverInviteLinks,
  isLoading = false,
  refetchLinks,
  onRevokeClick,
  onViewUsagesClick,
  revokingId,
  onError,
  displayHost,
  mountedTime,
}: InviteLinksCardProps) {
  const { t } = useI18n();
  const { localization } = useLocalization();
  const createInviteMutation = useCreateInviteLinkMutation();

  const [isCreateLinkOpen, setIsCreateLinkOpen] = useState(false);
  const [linkRole, setLinkRole] = useState<Role>(Role.MEMBER);
  const [linkExpiresIn, setLinkExpiresIn] = useState("7 days");
  const [linkMaxUses, setLinkMaxUses] = useState("1");
  const { copiedKey: copiedLinkId, copy } = useCopyToClipboard();

  if (!canEdit) return null;

  const resolvedRoleOptions = roleOptions ?? getOrgRoleOptions(t);
  const resolveRoleLabel = (role: string) =>
    getRoleLabel ? getRoleLabel(role) : getOrgRoleLabel(role, t);

  const handleCloseCreateLink = () => {
    if (createInviteMutation.isPending) return;
    setLinkRole(Role.MEMBER);
    setLinkExpiresIn("7 days");
    setLinkMaxUses("1");
    setIsCreateLinkOpen(false);
  };

  const handleCreateLink = async () => {
    try {
      await createInviteMutation.mutateAsync({
        role: linkRole,
        expiresIn: linkExpiresIn,
        maxUses: linkMaxUses,
      });
      toast.success(t("members.createLinkSuccess"));
      setLinkRole(Role.MEMBER);
      setLinkExpiresIn("7 days");
      setLinkMaxUses("1");
      setIsCreateLinkOpen(false);
      refetchLinks();
    } catch (err: unknown) {
      console.error(err);
      const msg = getApiErrorMessage(err, t);
      onError(msg);
    }
  };

  const handleCopyLink = (link: InviteLink) => {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : `http://${displayHost}`;
    const fullUrl = `${origin}/auth/join/${link.token}`;
    void copy(fullUrl, link.id);
  };

  return (
    <SettingsCard className="space-y-4">
      <div className="flex flex-wrap items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground shrink-0">
            <Link2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">
              {t("members.createLinkTitle")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t("members.pendingInvites")}
            </p>
          </div>
        </div>

        {!isCreateLinkOpen && (
          <AppButton
            type="button"
            onClick={() => setIsCreateLinkOpen(true)}
            icon={Plus}
            responsiveIconOnly
            className="ml-auto shrink-0"
          >
            {t("members.createLinkButton")}
          </AppButton>
        )}
      </div>

      {/* Section: New invite link (When Create link is clicked) */}
      {isCreateLinkOpen && (
        <div className="p-4 rounded-lg bg-muted/40 border border-border space-y-3 animate-in fade-in duration-150">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              {t("members.createLinkTitle")}
            </span>
            <AppButton
              variant="ghost"
              size="icon-sm"
              type="button"
              icon={X}
              disabled={createInviteMutation.isPending}
              onClick={handleCloseCreateLink}
              aria-label={t("common.close")}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="invite-link-role-trigger"
                className="block text-[11px] font-medium text-muted-foreground mb-1"
              >
                {t("members.roleLabel")}
              </label>
              <CustomSelect
                id="invite-link-role"
                aria-label={t("members.roleLabel")}
                value={linkRole}
                onChange={(val) => setLinkRole(val)}
                options={resolvedRoleOptions}
                className="w-full"
                triggerClassName="font-medium"
              />
            </div>

            <div>
              <label
                htmlFor="invite-link-expires-trigger"
                className="block text-[11px] font-medium text-muted-foreground mb-1"
              >
                {t("members.expiresInLabel")}
              </label>
              <CustomSelect
                id="invite-link-expires"
                aria-label={t("members.expiresInLabel")}
                value={linkExpiresIn}
                onChange={(val) => setLinkExpiresIn(val)}
                options={[
                  { value: "1 day", label: t("members.expires1Day") },
                  { value: "7 days", label: t("members.expires7Days") },
                  { value: "30 days", label: t("members.expires30Days") },
                  { value: "Never", label: t("members.expiresNever") },
                ]}
                className="w-full"
                triggerClassName="font-medium"
              />
            </div>

            <div>
              <label
                htmlFor="invite-link-max-uses-trigger"
                className="block text-[11px] font-medium text-muted-foreground mb-1"
              >
                {t("members.maxUsesLabel")} ({t("common.optional")})
              </label>
              <CustomSelect
                id="invite-link-max-uses"
                aria-label={`${t("members.maxUsesLabel")} (${t("common.optional")})`}
                value={linkMaxUses}
                onChange={(val) => setLinkMaxUses(val)}
                options={[
                  { value: "1", label: t("members.uses1") },
                  { value: "5", label: t("members.uses5") },
                  { value: "10", label: t("members.uses10") },
                  { value: "Unlimited", label: t("members.usesUnlimited") },
                ]}
                className="w-full"
                triggerClassName="font-medium"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <AppButton
              type="button"
              variant="outline"
              disabled={createInviteMutation.isPending}
              onClick={handleCloseCreateLink}
            >
              {t("common.cancel")}
            </AppButton>
            <AppButton
              type="button"
              pending={createInviteMutation.isPending}
              disabled={createInviteMutation.isPending}
              onClick={handleCreateLink}
            >
              {createInviteMutation.isPending
                ? t("common.saving")
                : t("members.createLinkButton")}
            </AppButton>
          </div>
        </div>
      )}

      {/* Invite links loading / list / empty state */}
      {!isCreateLinkOpen && isLoading && serverInviteLinks.length === 0 ? (
        <LoadingSpinner />
      ) : (
        !isCreateLinkOpen &&
        serverInviteLinks.length === 0 && (
          <div className="py-8 text-center space-y-2">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Link2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-xs font-semibold text-foreground">
              {t("members.noActiveInviteLinks")}
            </p>
            <p className="text-[11px] text-muted-foreground max-w-sm mx-auto">
              {t("members.noActiveInviteLinksDesc")}
            </p>
          </div>
        )
      )}

      {serverInviteLinks.length > 0 && (
        <div className="divide-y divide-border pt-1">
          {serverInviteLinks.map((link) => {
            const isCopied = copiedLinkId === link.id;
            const derived = resolveDerivedInviteStatus(link, mountedTime);
            const isLimitReached = derived === "LIMIT_REACHED";
            const isInactive = derived !== "ACTIVE";
            const expiryText =
              derived === "ACTIVE"
                ? formatInviteExpiry(
                    link.expiresAt,
                    link.status,
                    mountedTime,
                    t,
                  )
                : null;
            const usesText = t("members.usesCount", {
              used: link.usesCount,
              max: link.maxUses !== null ? link.maxUses : "∞",
            });
            const createdDateText = link.createdAt
              ? t("members.linkCreatedOn", {
                  date: formatDate(link.createdAt, "numeric", localization),
                })
              : null;
            const createdByText = t("members.createdByLabel", {
              name: link.createdByName || t("members.roleAdmin"),
            });
            const metaLine = [
              usesText,
              expiryText,
              createdDateText,
              createdByText,
            ]
              .filter(Boolean)
              .join(" • ");
            const recentUsages = link.recentUsages ?? [];
            const usageCount = Math.max(link.usesCount, recentUsages.length);

            return (
              <div
                key={link.id}
                className={`py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-opacity ${
                  isInactive ? "opacity-65" : ""
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-full shrink-0 mt-0.5 ${
                      isInactive
                        ? "bg-muted text-muted-foreground"
                        : "bg-secondary text-foreground"
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-foreground flex items-center gap-1">
                        <Shield
                          className="h-3 w-3 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span>{resolveRoleLabel(link.role)}</span>
                      </span>

                      {!isInactive ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[10px] px-1.5 py-0 h-4"
                        >
                          {t("common.active")}
                        </Badge>
                      ) : (
                        <Badge
                          variant="secondary"
                          className="text-[10px] px-1.5 py-0 h-4 text-muted-foreground"
                        >
                          {isLimitReached
                            ? t("members.linkLimitReached")
                            : t("members.linkExpired")}
                        </Badge>
                      )}

                      {usageCount > 0 && onViewUsagesClick && (
                        <button
                          type="button"
                          onClick={() => onViewUsagesClick(link)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 hover:bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {recentUsages.length > 0 && (
                            <span className="flex -space-x-1.5">
                              {recentUsages.slice(0, 3).map((usage) => (
                                <UserAvatar
                                  key={usage.id}
                                  name={usage.userName}
                                  avatarUrl={usage.userAvatarUrl}
                                  size="xs"
                                  rounded="full"
                                  className="ring-1 ring-background"
                                />
                              ))}
                            </span>
                          )}
                          <span className="tabular-nums">
                            {t("members.viewUsageHistory", {
                              count: usageCount,
                            })}
                          </span>
                        </button>
                      )}
                    </div>

                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {metaLine}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto shrink-0 pt-2 border-t border-border/60 sm:pt-0 sm:border-t-0">
                  {!isInactive && (
                    <AppButton
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={isCopied ? Check : Copy}
                      onClick={() => handleCopyLink(link)}
                      className={
                        isCopied
                          ? "[&_svg]:text-emerald-600 dark:[&_svg]:text-emerald-400"
                          : undefined
                      }
                    >
                      {isCopied ? t("common.copied") : t("members.copyLink")}
                    </AppButton>
                  )}

                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={Trash2}
                    pending={revokingId === link.id}
                    disabled={revokingId === link.id}
                    onClick={() => onRevokeClick(link.id)}
                    className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    {t("members.revokeLink")}
                  </AppButton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SettingsCard>
  );
}
