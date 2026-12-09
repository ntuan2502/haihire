"use client";

import { Columns3, ExternalLink } from "lucide-react";
import {
  AppButton,
  DetailDrawerHeader,
  MobileOverflowMenu,
} from "@/components/shared";
import type { Application, ApplicationStage } from "@/types";
import { useI18n } from "@/i18n";

export interface CandidateDrawerHeaderProps {
  currentApp: Application;
  drawerTab?: string;
  onClose: () => void;
  onViewInPipeline?: (appId: string, stage: ApplicationStage) => void;
}

export function CandidateDrawerHeader({
  currentApp,
  drawerTab,
  onClose,
  onViewInPipeline,
}: CandidateDrawerHeaderProps) {
  const { t } = useI18n();

  const fullPageHref =
    drawerTab && drawerTab !== "overview"
      ? `/applications/${currentApp.id}?tab=${drawerTab}`
      : `/applications/${currentApp.id}`;

  return (
    <DetailDrawerHeader
      onClose={onClose}
      leading={
        <span className="text-xs font-semibold text-muted-foreground truncate">
          {t("applications.applicationDetail")}
        </span>
      }
      actions={
        <>
          <div className="hidden sm:flex items-center gap-2">
            {onViewInPipeline && (
              <AppButton
                type="button"
                variant="outline"
                icon={Columns3}
                onClick={() => {
                  onViewInPipeline(currentApp.id, currentApp.stage);
                  onClose();
                }}
                className="bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary border-primary/20"
                title={t("pipeline.focusCandidate")}
              >
                {t("applications.viewInPipeline")}
              </AppButton>
            )}
            <AppButton
              href={fullPageHref}
              variant="outline"
              icon={ExternalLink}
              title={t("applications.openFullPage")}
            >
              {t("applications.openFullPage")}
            </AppButton>
          </div>
          {onViewInPipeline ? (
            <MobileOverflowMenu
              actions={[
                {
                  id: "view-in-pipeline",
                  label: t("applications.viewInPipeline"),
                  icon: Columns3,
                  onSelect: () => {
                    onViewInPipeline(currentApp.id, currentApp.stage);
                    onClose();
                  },
                },
                {
                  id: "open-full",
                  label: t("applications.openFullPage"),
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
              title={t("applications.openFullPage")}
              className="sm:hidden"
            >
              {t("applications.openFullPage")}
            </AppButton>
          )}
        </>
      }
    />
  );
}
