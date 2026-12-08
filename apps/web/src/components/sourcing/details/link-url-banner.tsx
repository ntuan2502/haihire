"use client";

import { useI18n } from "@/i18n";
import { Link2, Copy, Check } from "lucide-react";
import { AppButton } from "@/components/shared";

interface LinkUrlBannerProps {
  url: string;
  onCopy: () => void;
  isCopied: boolean;
}

export function LinkUrlBanner({ url, onCopy, isCopied }: LinkUrlBannerProps) {
  const { t } = useI18n();

  return (
    <div className="flex items-start sm:items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 py-3 rounded-xl bg-card text-card-foreground border border-border shadow-2xs overflow-hidden">
      <div className="flex items-start sm:items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <div className="hidden sm:flex h-8 w-8 rounded-lg bg-muted items-center justify-center shrink-0 text-muted-foreground">
          <Link2 className="h-4 w-4" aria-hidden="true" />
        </div>
        <p className="text-xs font-mono text-foreground break-all line-clamp-2 sm:line-clamp-1 select-all">
          {url}
        </p>
      </div>

      <AppButton
        type="button"
        variant="ghost"
        size="sm"
        icon={isCopied ? Check : Copy}
        onClick={onCopy}
        className={
          isCopied
            ? "shrink-0 font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-primary/10"
            : "shrink-0 font-semibold text-primary hover:bg-primary/10 hover:text-primary"
        }
      >
        <span>{isCopied ? t("common.copied") : t("common.copy")}</span>
      </AppButton>
    </div>
  );
}
