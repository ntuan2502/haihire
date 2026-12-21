"use client";

import { cn } from "cn";
import { Check, type LucideIcon } from "lucide-react";
import { useOptionalI18n } from "@/i18n/optional";
import { CountBadge } from "./count-badge";

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
  icon?: LucideIcon;
  title?: string;
  hideLabelOnMobile?: boolean;
}

export interface SegmentedTabsProps<T extends string = string> {
  tabs: TabItem<T>[];
  /** Single-select mode: active tab ID */
  activeTab?: T;
  /** Single-select mode: callback when tab changes */
  onChange?: (tabId: T) => void;
  /** Multi-select mode: enable toggle pills */
  multiSelect?: boolean;
  /** Multi-select mode: list of active tab IDs */
  activeTabs?: T[];
  /** Multi-select mode: callback when toggling a tab */
  onToggleTab?: (tabId: T) => void;
  /** Multi-select mode: special tab ID representing "All" (defaults to "ALL") */
  allTabId?: T;
  /** Multi-select mode: callback when user clicks "All" */
  onClearAll?: () => void;
  /** Single-select mode: ID of the controlled tabpanel element (`aria-controls`) */
  panelId?: string;
  /** Single-select mode: optional prefix to generate `id={`${tabIdPrefix}-${tab.id}`}` on tabs */
  tabIdPrefix?: string;
  /** Stretch tabs evenly on mobile (`grid-flow-col auto-cols-fr sm:inline-flex`) */
  fullWidthOnMobile?: boolean;
  /** Semantic ARIA pattern: "tabs" (tablist/tab) or "group" (group/button with aria-pressed) */
  roleMode?: "tabs" | "group";
  /** Allow wrapping tabs cleanly across narrow viewports instead of horizontal clipping */
  wrap?: boolean;
  ariaLabel?: string;
  className?: string;
  size?: "sm" | "md";
}

export function SegmentedTabs<T extends string = string>({
  tabs,
  activeTab,
  onChange,
  multiSelect = false,
  activeTabs = [],
  onToggleTab,
  allTabId = "ALL" as T,
  onClearAll,
  panelId,
  tabIdPrefix,
  fullWidthOnMobile = false,
  roleMode = "tabs",
  wrap = false,
  ariaLabel,
  className,
  size = "sm",
}: SegmentedTabsProps<T>) {
  const { t } = useOptionalI18n();

  const containerClasses = cn(
    wrap
      ? "inline-flex flex-wrap items-center h-auto py-0.5 gap-1 max-w-full 2xl:flex-nowrap 2xl:h-8"
      : fullWidthOnMobile
        ? "grid grid-flow-col auto-cols-fr w-full sm:w-auto sm:inline-flex items-center"
        : "inline-flex items-center max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0",
    "p-0.5 bg-muted rounded-lg border border-border gap-1",
    !wrap && (size === "sm" ? "h-8" : "h-9"),
    className,
  );

  if (multiSelect) {
    const isAllActive = activeTabs.length === 0;

    return (
      <div
        role="group"
        aria-label={ariaLabel || t("common.filterStatusTabs")}
        className={containerClasses}
      >
        {tabs.map((tab) => {
          const isAllTab = tab.id === allTabId;
          const isActive = isAllTab ? isAllActive : activeTabs.includes(tab.id);
          const Icon = tab.icon;

          const handleClick = () => {
            if (isAllTab) {
              onClearAll?.();
            } else {
              onToggleTab?.(tab.id);
            }
          };

          return (
            <button
              key={tab.id}
              type="button"
              title={tab.title}
              aria-label={tab.hideLabelOnMobile ? tab.label : undefined}
              aria-pressed={isActive}
              onClick={handleClick}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                wrap ? "h-7 2xl:h-full" : "h-full",
                fullWidthOnMobile && "min-w-0",
                size === "sm" ? "px-2.5 text-xs" : "px-3 text-xs sm:text-sm",
                isActive
                  ? "bg-card dark:bg-popover text-foreground shadow-xs ring-1 ring-border/50 font-semibold"
                  : "text-muted-foreground font-medium hover:text-foreground hover:bg-card/60 dark:hover:bg-popover/60",
              )}
            >
              {!isAllTab && isActive ? (
                <Check className="h-3 w-3 text-foreground stroke-[2.5] shrink-0" />
              ) : Icon ? (
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : null}
              <span
                className={cn(
                  tab.hideLabelOnMobile && "hidden sm:inline",
                  fullWidthOnMobile && "truncate",
                )}
              >
                {tab.label}
              </span>
              {tab.count !== undefined && (
                <CountBadge
                  count={tab.count}
                  tone={isActive ? "secondary" : "muted"}
                />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  const isGroupMode = roleMode === "group";

  return (
    <div
      role={isGroupMode ? "group" : "tablist"}
      aria-label={ariaLabel}
      className={containerClasses}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            id={tabIdPrefix ? `${tabIdPrefix}-${tab.id}` : undefined}
            role={isGroupMode ? undefined : "tab"}
            type="button"
            title={tab.title}
            aria-label={tab.hideLabelOnMobile ? tab.label : undefined}
            aria-pressed={isGroupMode ? isActive : undefined}
            aria-selected={isGroupMode ? undefined : isActive}
            aria-controls={isGroupMode ? undefined : panelId}
            onClick={() => onChange?.(tab.id)}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              wrap ? "h-7 2xl:h-full" : "h-full",
              fullWidthOnMobile && "min-w-0",
              size === "sm" ? "px-2.5 text-xs" : "px-3 text-xs sm:text-sm",
              isActive
                ? "bg-card dark:bg-popover text-foreground shadow-xs ring-1 ring-border/50 font-semibold"
                : "text-muted-foreground font-medium hover:text-foreground hover:bg-card/60 dark:hover:bg-popover/60",
            )}
          >
            {Icon && (
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span
              className={cn(
                tab.hideLabelOnMobile && "hidden sm:inline",
                fullWidthOnMobile && "truncate",
              )}
            >
              {tab.label}
            </span>
            {tab.count !== undefined && (
              <CountBadge
                count={tab.count}
                tone={isActive ? "secondary" : "muted"}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
