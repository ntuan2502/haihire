"use client";

import {
  SlideOver,
  LoadingSpinner,
  UserAvatar,
  StatusBadge,
  EmptySectionState,
} from "@/components/shared";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers";
import { useInviteLinkUsages } from "@/hooks/use-queries";
import { getOrgRoleLabel } from "@/lib/roles";
import { formatDateTime } from "@/lib/utils";
import type { InviteLink } from "@/types";
import { Shield, Users } from "lucide-react";

interface InviteUsageDrawerProps {
  link: InviteLink | null;
  isOpen: boolean;
  onClose: () => void;
  getRoleLabel?: (role: string) => string;
}

export function InviteUsageDrawer({
  link,
  isOpen,
  onClose,
  getRoleLabel,
}: InviteUsageDrawerProps) {
  const { t } = useI18n();
  const { localization } = useLocalization();
  const { data: usages = [], isLoading } = useInviteLinkUsages(
    link?.id ?? null,
    { enabled: isOpen && Boolean(link) },
  );

  const resolveRoleLabel = (role: string) =>
    getRoleLabel ? getRoleLabel(role) : getOrgRoleLabel(role, t);

  const resolvedUsages =
    usages.length > 0 ? usages : (link?.recentUsages ?? []);

  return (
    <SlideOver
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={t("members.usageHistoryTitle")}
      description={t("members.usageHistorySubtitle")}
    >
      {link && (
        <div className="flex flex-wrap items-center gap-2 px-4 sm:px-6 py-3 border-b border-border bg-muted/20 shrink-0">
          <StatusBadge variant="secondary" className="gap-1">
            <Shield className="h-3 w-3" aria-hidden="true" />
            <span>{resolveRoleLabel(link.role)}</span>
          </StatusBadge>
          <StatusBadge variant="outline" className="tabular-nums">
            {t("members.usesCount", {
              used: link.usesCount,
              max: link.maxUses !== null ? link.maxUses : "∞",
            })}
          </StatusBadge>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-2 pb-6">
        {isLoading && resolvedUsages.length === 0 ? (
          <div className="py-8">
            <LoadingSpinner />
          </div>
        ) : resolvedUsages.length === 0 ? (
          <div className="py-8">
            <EmptySectionState icon={Users} title={t("members.noLinkUsages")} />
          </div>
        ) : (
          <div className="divide-y divide-border">
            {resolvedUsages.map((usage) => (
              <div
                key={usage.id}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <UserAvatar
                    name={usage.userName}
                    avatarUrl={usage.userAvatarUrl}
                    size="sm"
                    rounded="full"
                    className="shrink-0 mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-foreground break-words">
                      {usage.userName}
                    </p>
                    <p className="text-xs text-muted-foreground break-all">
                      {usage.userEmail}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
                      {t("members.joinedAtLabel", {
                        date: formatDateTime(usage.usedAt, localization),
                      })}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </SlideOver>
  );
}
