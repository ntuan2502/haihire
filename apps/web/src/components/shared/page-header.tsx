import type { ComponentType, ReactNode } from "react";
import { cn } from "cn";

export interface PageHeaderProps {
  title: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  badge?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  bordered?: boolean;
  className?: string;
}

export function PageHeader({
  title,
  icon: Icon,
  badge,
  subtitle,
  actions,
  bordered = false,
  className,
}: PageHeaderProps) {
  const isCompact = !Icon && !subtitle;

  return (
    <div
      data-bordered={bordered ? "true" : undefined}
      className={cn(
        isCompact
          ? "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 min-h-8"
          : "flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4",
        bordered && "pb-5 border-b border-border",
        className,
      )}
    >
      <div
        className={cn(
          "flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1",
          isCompact && "basis-[140px]",
        )}
      >
        {Icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "flex items-center gap-2 sm:gap-2.5",
              isCompact ? "flex-nowrap min-w-0" : "flex-wrap",
            )}
          >
            <h1
              className={cn(
                "text-lg sm:text-2xl font-bold text-foreground tracking-tight",
                isCompact ? "truncate" : "break-words",
              )}
            >
              {title}
            </h1>
            {badge !== undefined &&
              badge !== null &&
              (typeof badge === "string" || typeof badge === "number" ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs leading-none font-semibold tabular-nums bg-secondary text-secondary-foreground border border-border shrink-0">
                  {badge}
                </span>
              ) : (
                badge
              ))}
          </div>
          {subtitle && (
            <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
          )}
        </div>
      </div>

      {actions && (
        <div
          className={cn(
            "flex flex-wrap items-center gap-2 shrink-0 max-w-full",
            !isCompact && "w-full sm:w-auto justify-end",
          )}
        >
          {actions}
        </div>
      )}
    </div>
  );
}
