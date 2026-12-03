"use client";

import type { ComponentType } from "react";
import { FileQuestion, ShieldAlert } from "lucide-react";
import { cn } from "cn";
import { useOptionalI18n } from "@/i18n/optional";
import { AppButton } from "./app-button";

export type StatusStateCode = "403" | "404";
export type StatusStateVariant = "card" | "page";
export type StatusStateActionVariant = "primary" | "outline";

export interface StatusStateAction {
  label: string;
  href?: string;
  onClick?: () => void;
  variant?: StatusStateActionVariant;
  icon?: ComponentType<{ className?: string }>;
}

export interface StatusStateProps {
  status: StatusStateCode;
  variant?: StatusStateVariant;
  title?: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  actionVariant?: StatusStateActionVariant;
  actionIcon?: ComponentType<{ className?: string }>;
  secondaryAction?: StatusStateAction;
  showCodeBadge?: boolean;
  headingAs?: "h1" | "h2";
  testId?: string;
  className?: string;
}

const STATUS_STYLE_MAP: Record<
  StatusStateCode,
  {
    icon: ComponentType<{ className?: string }>;
    iconBoxClass: string;
    role?: "alert";
  }
> = {
  "403": {
    icon: ShieldAlert,
    iconBoxClass:
      "bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 text-amber-600 dark:text-amber-400",
    role: "alert",
  },
  "404": {
    icon: FileQuestion,
    iconBoxClass: "bg-muted border border-border text-muted-foreground",
  },
};

function renderStatusAction(action: StatusStateAction) {
  const variant = action.variant === "outline" ? "outline" : "default";

  if (action.onClick) {
    return (
      <AppButton
        type="button"
        variant={variant}
        icon={action.icon}
        onClick={action.onClick}
        className="font-semibold"
      >
        <span>{action.label}</span>
      </AppButton>
    );
  }

  if (action.href) {
    return (
      <AppButton
        href={action.href}
        variant={variant}
        icon={action.icon}
        className="font-semibold"
      >
        <span>{action.label}</span>
      </AppButton>
    );
  }

  return null;
}

/**
 * Shared 403 / 404 state component with semantic styling (`card` for embedded panels,
 * `page` for standalone route error/restricted screens).
 */
export function StatusState({
  status,
  variant = "card",
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  actionVariant = "primary",
  actionIcon,
  secondaryAction,
  showCodeBadge,
  headingAs,
  testId,
  className,
}: StatusStateProps) {
  const { t } = useOptionalI18n();
  const config = STATUS_STYLE_MAP[status];
  const Icon = config.icon;
  const Heading = headingAs ?? (variant === "page" ? "h1" : "h2");
  const shouldShowCodeBadge = showCodeBadge ?? status === "404";

  const resolvedTitle =
    title ??
    (status === "403"
      ? t("errors.forbidden.title")
      : t("errors.notFound.title"));
  const resolvedDescription =
    description ??
    (status === "403"
      ? t("errors.forbidden.description")
      : t("errors.notFound.description"));

  const primaryAction: StatusStateAction | null = actionLabel
    ? {
        label: actionLabel,
        href: actionHref,
        onClick: onAction,
        variant: actionVariant,
        icon: actionIcon,
      }
    : null;

  const hasActions = Boolean(
    (primaryAction && (primaryAction.href || primaryAction.onClick)) ||
    (secondaryAction && (secondaryAction.href || secondaryAction.onClick)),
  );

  const cardBody = (
    <>
      <div
        className={cn(
          "flex h-14 w-14 shrink-0 items-center justify-center rounded-xl shadow-xs",
          config.iconBoxClass,
        )}
      >
        <Icon className="h-7 w-7" aria-hidden="true" />
      </div>

      {shouldShowCodeBadge && (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold tracking-wider bg-secondary text-secondary-foreground border border-border">
          {status}
        </span>
      )}

      <div className="space-y-1.5 max-w-md mx-auto">
        <Heading
          className={cn(
            "font-semibold tracking-tight text-foreground",
            variant === "page" ? "text-xl sm:text-2xl" : "text-base sm:text-lg",
          )}
        >
          {resolvedTitle}
        </Heading>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          {resolvedDescription}
        </p>
      </div>

      {hasActions && (
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {primaryAction && renderStatusAction(primaryAction)}
          {secondaryAction && renderStatusAction(secondaryAction)}
        </div>
      )}
    </>
  );

  if (variant === "page") {
    return (
      <div
        role={config.role}
        data-testid={testId}
        className={cn(
          "min-h-[65vh] w-full flex-1 flex flex-col items-center justify-center p-4 sm:p-6",
          className,
        )}
      >
        <div className="w-full max-w-lg p-6 sm:p-8 rounded-xl bg-card text-card-foreground border border-border shadow-xs flex flex-col items-center text-center space-y-5">
          {cardBody}
        </div>
      </div>
    );
  }

  return (
    <div
      role={config.role}
      data-testid={testId}
      className={cn(
        "rounded-xl border border-border bg-card text-card-foreground shadow-xs p-8 sm:p-10 flex flex-col items-center justify-center text-center space-y-4",
        className,
      )}
    >
      {cardBody}
    </div>
  );
}
