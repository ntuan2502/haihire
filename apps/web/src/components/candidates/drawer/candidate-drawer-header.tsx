"use client";

import { useRouter } from "next/navigation";
import { Pencil, ExternalLink } from "lucide-react";
import {
  AppButton,
  DetailDrawerHeader,
  MobileOverflowMenu,
} from "@/components/shared";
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
    <DetailDrawerHeader
      onClose={onClose}
      className="py-3.5"
      leading={
        <span className="text-xs font-semibold text-muted-foreground">
          {t("candidates.candidateDetail")}
        </span>
      }
      actions={
        <>
          <div className="hidden sm:flex items-center gap-2">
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
          <MobileOverflowMenu
            size="sm"
            actions={[
              ...(canUpdateCandidate
                ? [
                    {
                      id: "edit",
                      label: t("common.edit"),
                      icon: Pencil,
                      onSelect: () =>
                        router.push(`/candidates/${candidateId}/edit`),
                    },
                  ]
                : []),
              {
                id: "open-full",
                label: t("candidates.openFullPage"),
                icon: ExternalLink,
                onSelect: () => router.push(`/candidates/${candidateId}`),
              },
            ]}
          />
        </>
      }
    />
  );
}
