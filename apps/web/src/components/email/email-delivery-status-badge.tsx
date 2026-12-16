"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "cn";
import { StatusBadge } from "@/components/shared";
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

  const tone =
    status === "SENT" ? "success" : status === "FAILED" ? "danger" : "neutral";

  return (
    <StatusBadge
      tone={tone}
      className={cn(
        isMd ? "gap-1.5 px-2.5 font-bold shadow-2xs" : "gap-1",
        status === "SIMULATED" ? "font-semibold" : "font-bold",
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
    </StatusBadge>
  );
}
