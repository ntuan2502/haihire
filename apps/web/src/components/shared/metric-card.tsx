import type { ReactNode, ComponentType, SVGProps } from "react";
import Link from "next/link";
import { cn } from "cn";

export type MetricCardColor =
  "blue" | "indigo" | "emerald" | "amber" | "rose" | "slate";

export interface MetricCardProps {
  label: ReactNode;
  value: ReactNode;
  subtext?: ReactNode;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
  color?: MetricCardColor;
  variant?: "default" | "compact";
  href?: string;
  onClick?: () => void;
  className?: string;
  footer?: ReactNode;
  badge?: {
    text: string;
    variant?: "success" | "warning" | "danger" | "info" | "neutral";
  };
}

const COLOR_STYLES: Record<
  MetricCardColor,
  {
    iconBg: string;
    iconColor: string;
    iconBorder: string;
  }
> = {
  blue: {
    iconBg: "bg-sky-500/10",
    iconColor: "text-sky-700 dark:text-sky-400",
    iconBorder: "border-sky-500/20",
  },
  indigo: {
    iconBg: "bg-indigo-500/10",
    iconColor: "text-indigo-700 dark:text-indigo-400",
    iconBorder: "border-indigo-500/20",
  },
  emerald: {
    iconBg: "bg-emerald-500/10",
    iconColor: "text-emerald-700 dark:text-emerald-400",
    iconBorder: "border-emerald-500/20",
  },
  amber: {
    iconBg: "bg-amber-500/10",
    iconColor: "text-amber-700 dark:text-amber-400",
    iconBorder: "border-amber-500/20",
  },
  rose: {
    iconBg: "bg-rose-500/10",
    iconColor: "text-rose-700 dark:text-rose-400",
    iconBorder: "border-rose-500/20",
  },
  slate: {
    iconBg: "bg-muted",
    iconColor: "text-muted-foreground",
    iconBorder: "border-border",
  },
};

function getBadgeVariantClasses(
  variant?: "success" | "warning" | "danger" | "info" | "neutral",
) {
  if (variant === "success") return "text-emerald-700 dark:text-emerald-400";
  if (variant === "warning") return "text-amber-700 dark:text-amber-400";
  if (variant === "danger") return "text-rose-700 dark:text-rose-400";
  if (variant === "info") return "text-primary";
  return "text-muted-foreground";
}

export function MetricCard({
  label,
  value,
  subtext,
  icon: Icon,
  color = "blue",
  variant = "default",
  href,
  onClick,
  className,
  footer,
  badge,
}: MetricCardProps) {
  const styles = COLOR_STYLES[color] || COLOR_STYLES.blue;
  const isCompact = variant === "compact";

  const compactContent = (
    <div className="flex w-full flex-col justify-between gap-2 min-w-0">
      <div className="flex items-center gap-2 min-w-0">
        {Icon && (
          <Icon
            className={cn("h-4 w-4 shrink-0", styles.iconColor)}
            aria-hidden="true"
          />
        )}
        <p className="text-xs font-medium text-muted-foreground line-clamp-2 leading-snug">
          {label}
        </p>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5">
        <div className="text-2xl sm:text-3xl font-semibold font-sans tabular-nums text-foreground tracking-tight leading-none">
          {value}
        </div>
        {badge && (
          <span
            className={cn(
              "text-xs font-semibold tabular-nums shrink-0 whitespace-nowrap",
              getBadgeVariantClasses(badge.variant),
            )}
          >
            {badge.text}
          </span>
        )}
      </div>

      {subtext && (
        <div className="text-xs text-muted-foreground truncate">{subtext}</div>
      )}
      {footer && <div className="mt-1">{footer}</div>}
    </div>
  );

  const defaultContent = (
    <>
      <div className="min-w-0 flex-1 pr-3">
        <p className="text-xs font-medium text-muted-foreground truncate">
          {label}
        </p>
        <div className="flex items-baseline gap-2 mt-1">
          <div className="text-2xl sm:text-3xl font-semibold font-sans tabular-nums text-foreground tracking-tight">
            {value}
          </div>
          {badge && (
            <span
              className={cn(
                "text-xs font-semibold tabular-nums",
                getBadgeVariantClasses(badge.variant),
              )}
            >
              {badge.text}
            </span>
          )}
        </div>
        {subtext && (
          <div className="text-xs text-muted-foreground mt-0.5 truncate">
            {subtext}
          </div>
        )}
        {footer && <div className="mt-2">{footer}</div>}
      </div>

      {Icon && (
        <div
          className={cn(
            "h-11 w-11 rounded-xl flex items-center justify-center shrink-0 border",
            styles.iconBg,
            styles.iconColor,
            styles.iconBorder,
          )}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
    </>
  );

  const content = isCompact ? compactContent : defaultContent;

  const paddingClass = isCompact ? "p-3.5 sm:p-5" : "p-4 sm:p-5";

  const interactiveClasses = cn(
    "w-full text-left rounded-xl bg-card text-card-foreground border border-border flex transition-colors cursor-pointer hover:border-ring/40 hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    paddingClass,
    isCompact
      ? "flex-col items-stretch justify-between"
      : "items-center justify-between",
  );

  if (href) {
    return (
      <Link href={href} className={cn(interactiveClasses, className)}>
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(interactiveClasses, className)}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={cn(
        "rounded-xl bg-card text-card-foreground border border-border flex transition-colors",
        paddingClass,
        isCompact
          ? "flex-col items-stretch justify-between"
          : "items-center justify-between",
        className,
      )}
    >
      {content}
    </div>
  );
}
