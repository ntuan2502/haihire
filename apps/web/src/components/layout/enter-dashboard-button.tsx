"use client";

import { ArrowRight } from "lucide-react";
import { AppButton } from "@/components/shared";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/i18n";
import { cn } from "cn";

export interface EnterDashboardButtonProps {
  /** Optional custom text override (defaults to t("landing.enterDashboard")) */
  label?: string;
  /** Full-width style (used in mobile drawers) */
  fullWidth?: boolean;
  /** Custom additional className */
  className?: string;
  /** Click handler (e.g. to close mobile drawer) */
  onClick?: () => void;
}

export function EnterDashboardButton({
  label,
  fullWidth = false,
  className,
  onClick,
}: EnterDashboardButtonProps) {
  const { user } = useAuth();
  const { t } = useI18n();

  const href = user?.organizationId ? "/dashboard" : "/auth/onboarding";
  const text = label || t("landing.enterDashboard");

  return (
    <AppButton
      href={href}
      size={fullWidth ? "lg" : "default"}
      icon={ArrowRight}
      onClick={onClick}
      className={cn(
        "font-medium",
        fullWidth
          ? "w-full"
          : "h-auto px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm",
        className,
      )}
    >
      {text}
    </AppButton>
  );
}
