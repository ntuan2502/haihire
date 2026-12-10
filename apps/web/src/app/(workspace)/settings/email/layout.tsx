"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Mail, Sliders, History } from "lucide-react";
import { useI18n } from "@/i18n";
import { useHasPermission } from "@/hooks/use-has-permission";
import { PageHeader, StatusState } from "@/components/shared";
import { SettingsSubTabs } from "@/components/settings/settings-sub-tabs";

export default function EmailTemplatesLayout({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const canViewEmail = useHasPermission("email:view");

  const isTemplates = pathname === "/settings/email";
  const isSettings = pathname.startsWith("/settings/email/settings");
  const isLogs = pathname.startsWith("/settings/email/logs");

  const tabs = [
    {
      href: "/settings/email",
      label: t("email.tabTemplates"),
      icon: Mail,
      isActive: isTemplates,
    },
    {
      href: "/settings/email/settings",
      label: t("email.tabSettings"),
      icon: Sliders,
      isActive: isSettings,
    },
    {
      href: "/settings/email/logs",
      label: t("email.tabLogs"),
      icon: History,
      isActive: isLogs,
    },
  ];

  return (
    <div className="flex flex-1 flex-col w-full space-y-4 animate-in fade-in duration-200 min-w-0">
      <PageHeader title={t("email.title")} />

      {!canViewEmail ? (
        <StatusState
          status="403"
          variant="card"
          actionLabel={t("settings.backToSettings")}
          actionHref="/settings"
        />
      ) : (
        <>
          {/* Navigation Sub-Tabs */}
          <SettingsSubTabs ariaLabel={t("email.title")} items={tabs} />

          {children}
        </>
      )}
    </div>
  );
}
