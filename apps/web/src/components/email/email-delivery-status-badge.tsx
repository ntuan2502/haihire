"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "cn";
import { useI18n } from "@/i18n";
import type { EmailDeliveryStatus } from "@/lib/email-templates";

export interface EmailDeliveryStatusBadgeProps {
  status: EmailDeliveryStatus;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Shared delivery status badge for Sent Outbox rows, mobile cards, and preview modal.
 */
export function EmailDeliveryStatusBadge({
  status,
  size = "sm",
  className,
}: EmailDeliveryStatusBadgeProps) {
  const { t } = useI18n();
  const isMd = size === "md";
  const iconClass = isMd ? "h-3.5 w-3.5 shrink-0" : "h-3 w-3 shrink-0";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full shrink-0 border",
        isMd
          ? "gap-1.5 px-2.5 py-0.5 text-[11px] font-bold shadow-2xs"
          : "gap-1 px-2 py-0.5 text-[10px]",
        status === "SENT" &&
          "font-bold bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:border-emerald-800 dark:text-emerald-300",
        status === "SIMULATED" &&
          "font-semibold bg-secondary text-secondary-foreground border-border",
        status === "FAILED" &&
          "font-bold bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/70 dark:border-rose-800 dark:text-rose-300",
        className,
      )}
    >
      {status === "SENT" && (
        <CheckCircle2 className={iconClass} aria-hidden="true" />
      )}
      {status === "FAILED" && (
        <AlertCircle className={iconClass} aria-hidden="true" />
      )}
      <span>
        {status === "SENT"
          ? t("email.statusSent")
          : status === "SIMULATED"
            ? t("email.statusSimulated")
            : t("email.statusFailed")}
      </span>
    </span>
  );
}
