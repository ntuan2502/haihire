"use client";

import Link from "next/link";
import { Building2, LogOut } from "lucide-react";
import { SettingsButton } from "@/components/settings/settings-button";
import { SettingsCard } from "@/components/settings/settings-card";
import { OrganizationLogo } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { getOrgRoleLabel } from "@/lib/roles";
import { cn } from "@/lib/utils";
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
            <Badge
              variant="secondary"
              className="mt-1 text-[10px] px-1.5 py-0 h-4"
            >
              {getOrgRoleLabel(isOwner ? "OWNER" : role, t)}
            </Badge>
          </div>
        </div>

        {!isOwner ? (
          <SettingsButton
            type="button"
            variant="destructive"
            icon={LogOut}
            onClick={onLeaveClick}
            className="shrink-0"
          >
            {t("settings.leaveOrgButton")}
          </SettingsButton>
        ) : (
          <Link
            href="/settings/members"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "text-xs font-medium shrink-0",
            )}
          >
            {t("settings.goToMembersTransfer")}
          </Link>
        )}
      </div>

      {isOwner && (
        <p className="text-[11px] text-muted-foreground">
          {t("settings.ownerLeaveHint")}
        </p>
      )}
    </SettingsCard>
  );
}
