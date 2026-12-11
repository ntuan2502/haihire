"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Brain, Plug } from "lucide-react";
import { LoadingSpinner, PageHeader, StatusState } from "@/components/shared";
import { SettingsSubTabs } from "@/components/settings/settings-sub-tabs";
import { usePermissionState } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";

export default function IntegrationsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const { allowed: canManageIntegrations, isLoading: permLoading } =
    usePermissionState("settings:manage_integrations");

  const isWebhooks = pathname.startsWith("/settings/integrations/webhooks");
  const isAi =
    pathname === "/settings/integrations" ||
    pathname.startsWith("/settings/integrations/ai");

  const tabs = [
    {
      href: "/settings/integrations/ai",
      label: t("settings.integrations.tabs.ai"),
      icon: Brain,
      isActive: isAi && !isWebhooks,
    },
    {
      href: "/settings/integrations/webhooks",
      label: t("settings.integrations.tabs.webhooks"),
      icon: Plug,
      isActive: isWebhooks,
    },
  ];

  return (
    <div className="w-full space-y-4 animate-in fade-in duration-200">
      <PageHeader title={t("settings.integrations.title")} />

      {permLoading ? (
        <LoadingSpinner />
      ) : !canManageIntegrations ? (
        <StatusState
          status="403"
          variant="card"
          actionLabel={t("common.dashboard")}
          actionHref="/dashboard"
        />
      ) : (
        <>
          <SettingsSubTabs
            ariaLabel={t("settings.integrations.title")}
            items={tabs}
          />
          {children}
        </>
      )}
    </div>
  );
}
