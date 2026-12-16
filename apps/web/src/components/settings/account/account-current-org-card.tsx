"use client";

import { Building2, LogOut } from "lucide-react";
import { SettingsCard } from "@/components/settings/settings-card";
import { AppButton, OrganizationLogo, StatusBadge } from "@/components/shared";
import { useI18n } from "@/i18n";
import { getOrgRoleLabel } from "@/lib/roles";
import type { Organization, User } from "@/types";

interface AccountCurrentOrgCardProps {
  organization: Organization;
  role: User["role"] | string;
  isOwner: boolean;
  onLeaveClick: () => void;
}

export function AccountCurrentOrgCard({
  organization,
  role,
  isOwner,
  onLeaveClick,
}: AccountCurrentOrgCardProps) {
  const { t } = useI18n();

  return (
    <SettingsCard className="space-y-4">
      <div className="flex items-start gap-3 pb-4 border-b border-border">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground shrink-0">
          <Building2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            {t("settings.currentOrgSectionTitle")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("settings.currentOrgSectionDesc")}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <OrganizationLogo
            name={organization.name}
            logoUrl={organization.logoUrl}
            size="md"
            decorative
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground truncate">
              {organization.name}
            </p>
            <StatusBadge
              variant="secondary"
              className="mt-1 text-xs px-1.5 py-0 h-4"
            >
              {getOrgRoleLabel(isOwner ? "OWNER" : role, t)}
            </StatusBadge>
          </div>
        </div>

        {!isOwner ? (
          <AppButton
            type="button"
            variant="destructive"
            icon={LogOut}
            onClick={onLeaveClick}
            className="self-end sm:self-auto shrink-0"
          >
            {t("settings.leaveOrgButton")}
          </AppButton>
        ) : (
          <AppButton
            href="/settings/members"
            variant="outline"
            className="self-end sm:self-auto shrink-0"
          >
            {t("settings.goToMembersTransfer")}
          </AppButton>
        )}
      </div>

      {isOwner && (
        <p className="text-xs text-muted-foreground">
          {t("settings.ownerLeaveHint")}
        </p>
      )}
    </SettingsCard>
  );
}
