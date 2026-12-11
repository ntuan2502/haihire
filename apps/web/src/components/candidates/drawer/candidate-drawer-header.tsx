"use client";

import { Pencil, ExternalLink } from "lucide-react";
import {
  AppButton,
  DetailDrawerHeader,
  MobileOverflowMenu,
} from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import type { CandidateDetailTab } from "@/components/candidates/shared/candidate-detail-tabs";

export interface CandidateDrawerHeaderProps {
  candidateId: string;
  drawerTab?: CandidateDetailTab;
  onClose: () => void;
}

export function CandidateDrawerHeader({
  candidateId,
  drawerTab,
  onClose,
}: CandidateDrawerHeaderProps) {
  const { t } = useI18n();
  const canUpdateCandidate = useHasPermission("candidate:update");

  const editHref = `/candidates/${candidateId}/edit`;
  const fullPageHref =
    drawerTab && drawerTab !== "applications"
      ? `/candidates/${candidateId}?tab=${drawerTab}`
      : `/candidates/${candidateId}`;

  return (
    <DetailDrawerHeader
      onClose={onClose}
      leading={
        <span className="text-xs font-semibold text-muted-foreground truncate">
          {t("candidates.candidateDetail")}
        </span>
      }
      actions={
        <>
          <div className="hidden sm:flex items-center gap-2">
            {canUpdateCandidate && (
              <AppButton
                href={editHref}
                variant="outline"
                icon={Pencil}
                title={t("common.edit")}
              >
                {t("common.edit")}
              </AppButton>
            )}
            <AppButton
              href={fullPageHref}
              variant="outline"
              icon={ExternalLink}
              title={t("candidates.openFullPage")}
            >
              {t("candidates.openFullPage")}
            </AppButton>
          </div>
          {canUpdateCandidate ? (
            <MobileOverflowMenu
              actions={[
                {
                  id: "edit",
                  label: t("common.edit"),
                  icon: Pencil,
                  href: editHref,
                },
                {
                  id: "open-full",
                  label: t("candidates.openFullPage"),
                  icon: ExternalLink,
                  href: fullPageHref,
                },
              ]}
            />
          ) : (
            <AppButton
              href={fullPageHref}
              variant="outline"
              icon={ExternalLink}
              responsiveIconOnly
              title={t("candidates.openFullPage")}
              className="sm:hidden"
            >
              {t("candidates.openFullPage")}
            </AppButton>
          )}
        </>
      }
    />
  );
}
