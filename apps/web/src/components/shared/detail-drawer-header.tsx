"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { AppButton } from "./app-button";

export interface DetailDrawerHeaderProps {
  leading: ReactNode;
  actions?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  className?: string;
}

export function DetailDrawerHeader({
  leading,
  actions,
  onClose,
  closeLabel,
  className,
}: DetailDrawerHeaderProps) {
  const { t } = useI18n();

  return (
    <div
      className={cn(
        "shrink-0 flex items-center justify-between gap-2 border-b border-border px-4 sm:px-6 py-3",
        className,
      )}
    >
      <div className="min-w-0 flex-1 flex items-center">{leading}</div>
      <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
        {actions}
        <AppButton
          type="button"
          variant="ghost"
          size="icon-sm"
          icon={X}
          onClick={onClose}
          aria-label={closeLabel ?? t("common.close")}
          className="text-muted-foreground hover:text-foreground shrink-0 -mr-2"
        />
      </div>
    </div>
  );
}
