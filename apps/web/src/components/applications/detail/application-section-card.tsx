"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { useI18n } from "@/i18n";
import { SectionCard } from "@/components/shared";

export interface ApplicationSectionCardProps {
  icon: LucideIcon;
  title: string;
  statusMeta?: ReactNode;
  headerActions?: ReactNode;
  collapsible?: boolean;
  keepMounted?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  defaultCollapsed?: boolean;
  bodyDivider?: boolean;
  testId?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Shared section card frame modeled after AiScoreCard so all application detail
 * tabs share an identical header bar, icon badge, spacing, and collapse behavior.
 */
export function ApplicationSectionCard({
  icon,
  title,
  statusMeta,
  headerActions,
  collapsible = false,
  keepMounted = false,
  collapsed,
  onToggleCollapse,
  defaultCollapsed = false,
  bodyDivider = false,
  testId,
  className,
  children,
}: ApplicationSectionCardProps) {
  const { t } = useI18n();
  return (
    <SectionCard
      icon={icon}
      title={title}
      badge={statusMeta}
      actions={headerActions}
      collapsible={collapsible}
      keepMounted={keepMounted}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      defaultCollapsed={defaultCollapsed}
      headerDivider={bodyDivider}
      collapseLabel={t("common.collapse")}
      expandLabel={t("common.expand")}
      testId={testId}
      className={className}
    >
      {children}
    </SectionCard>
  );
}
