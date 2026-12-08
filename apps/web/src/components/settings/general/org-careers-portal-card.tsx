"use client";

import { ExternalLink, Globe } from "lucide-react";
import { SettingsCard } from "@/components/settings/settings-card";
import { AppButton } from "@/components/shared";
import { useI18n } from "@/i18n";

interface OrgCareersPortalCardProps {
  displayHost: string;
  orgSlug: string;
}

export function OrgCareersPortalCard({
  displayHost,
  orgSlug,
}: OrgCareersPortalCardProps) {
  const { t } = useI18n();

  return (
    <SettingsCard className="space-y-4">
      <div className="flex items-start gap-3 pb-4 border-b border-border">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground shrink-0">
          <Globe className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-foreground">
            {t("settings.publicJobBoardLink")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("settings.workspaceSummaryDesc")}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-muted/40 p-3.5 space-y-1.5">
        <p className="text-[11px] font-semibold text-muted-foreground">
          {t("settings.urlSlug")}
        </p>
        <p
          suppressHydrationWarning
          className="text-xs font-mono text-foreground break-all"
        >
          {displayHost}/careers/{orgSlug || "..."}
        </p>
      </div>

      <AppButton
        href={orgSlug ? `/careers/${orgSlug}` : "/careers"}
        target="_blank"
        rel="noopener noreferrer"
        variant="outline"
        icon={ExternalLink}
        className="font-semibold"
      >
        <span>{t("settings.openPublicCareers")}</span>
      </AppButton>
    </SettingsCard>
  );
}
