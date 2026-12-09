"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, type LucideIcon } from "lucide-react";
import { AppButton } from "@/components/shared";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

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

function getSectionBodyClassName(bodyDivider: boolean): string {
  return bodyDivider
    ? "-mx-5 sm:-mx-6 px-5 sm:px-6 pt-3.5 border-t border-border"
    : "";
}

/**
 * Shared section card frame modeled after AiScoreCard so all application detail
 * tabs share an identical header bar, icon badge, spacing, and collapse behavior.
 */
export function ApplicationSectionCard({
  icon: Icon,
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
  const [internalCollapsed, setInternalCollapsed] = useState(defaultCollapsed);

  const isControlled = typeof collapsed === "boolean";
  const isCollapsed = isControlled ? collapsed : internalCollapsed;

  const handleToggleCollapse = () => {
    if (onToggleCollapse) {
      onToggleCollapse();
      return;
    }
    if (!isControlled) {
      setInternalCollapsed((prev) => !prev);
    }
  };

  return (
    <div
      data-testid={testId}
      className={cn(
        "rounded-xl border border-border bg-card text-card-foreground p-5 sm:p-6 shadow-xs space-y-4",
        className,
      )}
    >
      <div className="flex flex-wrap items-start sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-foreground min-w-0 break-words">
            {title}
          </h3>
          {statusMeta}
        </div>

        {(headerActions || collapsible) && (
          <div className="flex flex-wrap items-center justify-end gap-1.5 ml-auto shrink-0 max-w-full">
            {headerActions}
            {collapsible && (
              <AppButton
                type="button"
                variant="ghost"
                size="icon-sm"
                icon={isCollapsed ? ChevronDown : ChevronUp}
                onClick={handleToggleCollapse}
                aria-expanded={!isCollapsed}
                aria-label={
                  isCollapsed ? t("common.expand") : t("common.collapse")
                }
                className="text-muted-foreground hover:text-foreground"
              />
            )}
          </div>
        )}
      </div>

      {keepMounted ? (
        <div
          className={cn(
            getSectionBodyClassName(bodyDivider),
            isCollapsed && "hidden",
          )}
          hidden={isCollapsed}
          aria-hidden={isCollapsed || undefined}
        >
          {children}
        </div>
      ) : (
        !isCollapsed && (
          <div className={getSectionBodyClassName(bodyDivider)}>{children}</div>
        )
      )}
    </div>
  );
}
