"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/i18n";
import type { TrackingLinkItem } from "@haihire/shared";
import { getChannelColor } from "../channel-badge";
import { getChannelLabel } from "../sourcing-utils";
import { Sliders } from "lucide-react";

interface LinkConfigCardProps {
  link: TrackingLinkItem;
}

function ConfigRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3 py-0.5">
      <span className="text-muted-foreground font-medium shrink-0">
        {label}
      </span>
      {children}
    </div>
  );
}

function UtmValuePill({ value }: { value: string | null }) {
  if (!value) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <span
      className="inline-block w-fit font-mono text-xs text-secondary-foreground bg-secondary px-2 py-0.5 rounded-md break-all sm:truncate sm:max-w-[60%]"
      title={value}
    >
      {value}
    </span>
  );
}

export function LinkConfigCard({ link }: LinkConfigCardProps) {
  const { t } = useI18n();

  const channelColor = getChannelColor(link.source);
  const channelName = getChannelLabel(t, link.source, link.customSource);

  const utmSource = link.utmSource || link.source.toLowerCase();
  const utmMedium = link.utmMedium || link.medium || "—";
  const utmCampaign = link.utmCampaign || link.campaign || null;
  const utmTerm = link.utmTerm || null;
  const utmContent = link.utmContent || null;

  return (
    <div className="rounded-xl bg-card text-card-foreground border border-border shadow-2xs p-5 space-y-5">
      <div className="flex items-center gap-2">
        <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
          <Sliders className="h-4 w-4" aria-hidden="true" />
        </div>
        <h3 className="text-sm font-bold text-foreground">
          {t("sourcing.details.configTitle")}
        </h3>
      </div>

      <div className="space-y-3 text-xs">
        <ConfigRow label={t("sourcing.details.configChannel")}>
          <div className="flex items-center gap-1.5 font-bold text-foreground min-w-0">
            <span className={`h-2 w-2 rounded-full shrink-0 ${channelColor}`} />
            <span className="break-words sm:truncate">{channelName}</span>
          </div>
        </ConfigRow>

        <ConfigRow label={t("sourcing.details.configCode")}>
          <span className="inline-block w-fit font-mono text-secondary-foreground font-semibold bg-secondary px-2 py-0.5 rounded-md break-all sm:truncate sm:max-w-[60%]">
            {link.token}
          </span>
        </ConfigRow>

        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3 py-0.5">
          <span className="text-muted-foreground font-medium shrink-0">
            {t("sourcing.details.configJobScope")}
          </span>
          <span
            className="font-semibold text-foreground sm:text-right min-w-0 break-words sm:max-w-[260px] leading-relaxed"
            title={link.jobTitle || t("sourcing.details.allJobs")}
          >
            {link.jobTitle || t("sourcing.details.allJobs")}
          </span>
        </div>
      </div>

      <div className="pt-3 border-t border-border space-y-3">
        <p className="text-[10px] font-bold text-muted-foreground">
          {t("sourcing.details.configUtmParameters")}
        </p>

        <div className="space-y-2.5 text-xs">
          <ConfigRow label={t("sourcing.details.configSource")}>
            <span className="font-mono text-foreground min-w-0 break-all sm:truncate sm:text-right">
              {utmSource}
            </span>
          </ConfigRow>

          <ConfigRow label={t("sourcing.details.configMedium")}>
            <span className="font-mono text-foreground min-w-0 break-all sm:truncate sm:text-right">
              {utmMedium}
            </span>
          </ConfigRow>

          <ConfigRow label={t("sourcing.details.configCampaign")}>
            <UtmValuePill value={utmCampaign} />
          </ConfigRow>

          <ConfigRow label={t("sourcing.details.configTerm")}>
            <UtmValuePill value={utmTerm} />
          </ConfigRow>

          <ConfigRow label={t("sourcing.details.configContent")}>
            <UtmValuePill value={utmContent} />
          </ConfigRow>
        </div>
      </div>
    </div>
  );
}
