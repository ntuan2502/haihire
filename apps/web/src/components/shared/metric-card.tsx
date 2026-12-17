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

export function MetricCard({
  label,
  value,
  subtext,
  icon: Icon,
  color = "blue",
  href,
  onClick,
  className,
  footer,
  badge,
}: MetricCardProps) {
  const styles = COLOR_STYLES[color] || COLOR_STYLES.blue;

  const content = (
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
                badge.variant === "success" &&
                  "text-emerald-700 dark:text-emerald-400",
                badge.variant === "warning" &&
                  "text-amber-700 dark:text-amber-400",
                badge.variant === "danger" &&
                  "text-rose-700 dark:text-rose-400",
                badge.variant === "info" && "text-primary",
                (!badge.variant || badge.variant === "neutral") &&
                  "text-muted-foreground",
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

  const interactiveClasses =
    "w-full text-left p-4 sm:p-5 rounded-xl bg-card text-card-foreground border border-border flex items-center justify-between transition-colors cursor-pointer hover:border-ring/40 hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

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
        "p-4 sm:p-5 rounded-xl bg-card text-card-foreground border border-border flex items-center justify-between transition-colors",
        className,
      )}
    >
      {content}
    </div>
  );
}
