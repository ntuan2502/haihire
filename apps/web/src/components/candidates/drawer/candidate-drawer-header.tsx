"use client";

import { useRouter } from "next/navigation";
import { Pencil, ExternalLink, X } from "lucide-react";
import { AppButton } from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";

export interface CandidateDrawerHeaderProps {
  candidateId: string;
  onClose: () => void;
}

export function CandidateDrawerHeader({
  candidateId,
  onClose,
}: CandidateDrawerHeaderProps) {
  const router = useRouter();
  const { t } = useI18n();
  const canUpdateCandidate = useHasPermission("candidate:update");

  return (
    <div className="shrink-0 flex items-center justify-between gap-2 flex-wrap border-b border-border px-4 sm:px-6 py-3.5">
      <span className="text-xs font-semibold text-muted-foreground">
        {t("candidates.candidateDetail")}
      </span>
      <AppButton
        type="button"
        variant="ghost"
        size="icon-sm"
        icon={X}
        onClick={onClose}
        aria-label={t("common.close")}
        className="text-muted-foreground hover:text-foreground shrink-0 sm:order-last"
      />
      <div className="flex items-center justify-end gap-2 flex-wrap w-full sm:w-auto sm:ml-auto">
        {canUpdateCandidate && (
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            icon={Pencil}
            onClick={() => router.push(`/candidates/${candidateId}/edit`)}
            className="shadow-xs"
            aria-label={t("common.edit")}
            title={t("common.edit")}
          >
            {t("common.edit")}
          </AppButton>
        )}
        <AppButton
          type="button"
          variant="outline"
          size="sm"
          icon={ExternalLink}
          onClick={() => router.push(`/candidates/${candidateId}`)}
          className="shadow-xs"
          aria-label={t("candidates.openFullPage")}
          title={t("candidates.openFullPage")}
        >
          {t("candidates.openFullPage")}
        </AppButton>
      </div>
    </div>
  );
}
