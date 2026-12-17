"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { ChevronDown, ChevronUp, type LucideIcon } from "lucide-react";
import { AppButton } from "./app-button";
import { useOptionalI18n } from "@/i18n/optional";
import { cn } from "@/lib/utils";

export type SectionCardPadding = "none" | "sm" | "default";

const PADDING_CLASSES: Record<SectionCardPadding, string> = {
  none: "p-0",
  sm: "p-4",
  default: "p-5 sm:p-6",
};

export interface SectionCardProps extends Omit<ComponentProps<"div">, "title"> {
  title?: ReactNode;
  headingAs?: "h2" | "h3";
  description?: ReactNode;
  icon?: LucideIcon;
  badge?: ReactNode;
  actions?: ReactNode;
  padding?: SectionCardPadding;
  headerDivider?: boolean;
  collapsible?: boolean;
  keepMounted?: boolean;
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onToggleCollapse?: () => void;
  collapseLabel?: string;
  expandLabel?: string;
  testId?: string;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
  children?: ReactNode;
}

function resolveBodyClassName(
  headerDivider: boolean,
  padding: SectionCardPadding,
  contentClassName?: string,
): string {
  const dividerClasses = headerDivider
    ? padding === "default"
      ? "-mx-5 sm:-mx-6 px-5 sm:px-6 pt-3.5 border-t border-border"
      : padding === "sm"
        ? "-mx-4 px-4 pt-3 border-t border-border"
        : "pt-3 border-t border-border"
    : "";

  return cn(dividerClasses, contentClassName);
}

/**
 * Unified workspace card frame (`rounded-xl border bg-card shadow-xs`).
 * Provides consistent header bar, optional icon badge, right-aligned actions,
 * divider, and optional collapse behavior.
 */
export function SectionCard({
  title,
  headingAs = "h3",
  description,
  icon: Icon,
  badge,
  actions,
  padding = "default",
  headerDivider = false,
  collapsible = false,
  keepMounted = false,
  collapsed,
  defaultCollapsed = false,
  onToggleCollapse,
  collapseLabel,
  expandLabel,
  testId,
  className,
  headerClassName,
  contentClassName,
  children,
  ...rest
}: SectionCardProps) {
  const { t } = useOptionalI18n();
  const [internalCollapsed, setInternalCollapsed] = useState(defaultCollapsed);

  const isControlled = typeof collapsed === "boolean";
  const isCollapsed = isControlled ? collapsed : internalCollapsed;

  const HeadingTag = headingAs;
  const hasHeader = Boolean(
    title || description || Icon || badge || actions || collapsible,
  );
  const needsBodyWrapper = Boolean(
    hasHeader ||
    collapsible ||
    keepMounted ||
    headerDivider ||
    contentClassName,
  );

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
      {...rest}
      className={cn(
        "min-w-0 w-full rounded-xl border border-border bg-card text-card-foreground shadow-xs",
        PADDING_CLASSES[padding],
        hasHeader && "space-y-4",
        className,
      )}
    >
      {hasHeader && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2.5 min-h-8",
            headerClassName,
          )}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {Icon && (
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-2 min-w-0">
                {title &&
                  (typeof title === "string" ? (
                    <HeadingTag className="text-sm font-semibold text-foreground min-w-0 truncate">
                      {title}
                    </HeadingTag>
                  ) : (
                    title
                  ))}
                {badge}
              </div>
              {description &&
                (typeof description === "string" ? (
                  <p className="text-xs text-muted-foreground">{description}</p>
                ) : (
                  description
                ))}
            </div>
          </div>

          {(actions || collapsible) && (
            <div className="flex items-center justify-end gap-1.5 ml-auto shrink-0 max-w-full">
              {actions}
              {collapsible && (
                <AppButton
                  type="button"
                  variant="ghost"
                  size="icon"
                  icon={isCollapsed ? ChevronDown : ChevronUp}
                  onClick={handleToggleCollapse}
                  aria-expanded={!isCollapsed}
                  aria-label={
                    isCollapsed
                      ? expandLabel || t("common.expand")
                      : collapseLabel || t("common.collapse")
                  }
                  className="text-muted-foreground hover:text-foreground shrink-0"
                />
              )}
            </div>
          )}
        </div>
      )}

      {!needsBodyWrapper ? (
        children
      ) : keepMounted ? (
        <div
          className={cn(
            resolveBodyClassName(headerDivider, padding, contentClassName),
            isCollapsed && "hidden",
          )}
          hidden={isCollapsed}
          aria-hidden={isCollapsed || undefined}
        >
          {children}
        </div>
      ) : (
        !isCollapsed && (
          <div
            className={resolveBodyClassName(
              headerDivider,
              padding,
              contentClassName,
            )}
          >
            {children}
          </div>
        )
      )}
    </div>
  );
}
