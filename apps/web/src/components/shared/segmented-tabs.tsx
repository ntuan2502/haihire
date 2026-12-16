"use client";

import { cn } from "cn";
import { Check } from "lucide-react";
import { useOptionalI18n } from "@/i18n/optional";

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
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
  className,
  size = "sm",
}: SegmentedTabsProps<T>) {
  const { t } = useOptionalI18n();

  if (multiSelect) {
    const isAllActive = activeTabs.length === 0;

    return (
      <div
        role="group"
        aria-label={t("common.filterStatusTabs")}
        className={cn(
          "inline-flex items-center p-0.5 bg-muted rounded-lg border border-border max-w-full overflow-x-auto scrollbar-none shrink-0 gap-1",
          size === "sm" ? "h-8" : "h-9",
          className,
        )}
      >
        {tabs.map((tab) => {
          const isAllTab = tab.id === allTabId;
          const isActive = isAllTab ? isAllActive : activeTabs.includes(tab.id);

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
              aria-pressed={isActive}
              onClick={handleClick}
              className={cn(
                "flex h-full items-center gap-1.5 rounded-md whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 select-none",
                size === "sm" ? "px-2.5 text-xs" : "px-3 text-xs sm:text-sm",
                isActive
                  ? "bg-background text-foreground shadow-xs font-semibold"
                  : "text-muted-foreground font-medium hover:text-foreground hover:bg-background/50",
              )}
            >
              {!isAllTab && isActive && (
                <Check className="h-3 w-3 text-foreground stroke-[2.5]" />
              )}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={cn(
                    "inline-flex h-4 min-w-4 items-center justify-center px-1.5 rounded-full text-xs font-semibold transition-colors leading-none tabular-nums",
                    isActive
                      ? "bg-secondary text-secondary-foreground"
                      : "bg-background/70 text-muted-foreground",
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // Single-select mode fallback
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex items-center p-0.5 bg-muted rounded-lg border border-border max-w-full overflow-x-auto scrollbar-none shrink-0 gap-1",
        size === "sm" ? "h-8" : "h-9",
        className,
      )}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            id={tabIdPrefix ? `${tabIdPrefix}-${tab.id}` : undefined}
            role="tab"
            type="button"
            aria-selected={isActive}
            aria-controls={panelId}
            onClick={() => onChange?.(tab.id)}
            className={cn(
              "flex h-full items-center gap-1.5 rounded-md whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 select-none",
              size === "sm" ? "px-2.5 text-xs" : "px-3 text-xs sm:text-sm",
              isActive
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground font-medium hover:text-foreground hover:bg-background/50",
            )}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={cn(
                  "inline-flex h-4 min-w-4 items-center justify-center px-1.5 rounded-full text-xs font-semibold transition-colors leading-none tabular-nums",
                  isActive
                    ? "bg-secondary text-secondary-foreground"
                    : "bg-background/70 text-muted-foreground",
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
