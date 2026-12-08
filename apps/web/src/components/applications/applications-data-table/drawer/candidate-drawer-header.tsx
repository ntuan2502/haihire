"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, Columns3, ExternalLink } from "lucide-react";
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
  const router = useRouter();
  const { t } = useI18n();

  const fullPageHref =
    drawerTab && drawerTab !== "overview"
      ? `/applications/${currentApp.id}?tab=${drawerTab}`
      : `/applications/${currentApp.id}`;

  return (
    <DetailDrawerHeader
      onClose={onClose}
      leading={
        <AppButton
          type="button"
          variant="ghost"
          size="sm"
          icon={ArrowLeft}
          onClick={onClose}
          className="-ml-2 text-muted-foreground hover:text-foreground font-semibold"
        >
          <span>{t("applications.backToTable")}</span>
        </AppButton>
      }
      actions={
        <>
          <div className="hidden sm:flex items-center gap-2">
            {onViewInPipeline && (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                icon={Columns3}
                onClick={() => {
                  onViewInPipeline(currentApp.id, currentApp.stage);
                  onClose();
                }}
                className="bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary border-primary/20"
                title={t("pipeline.focusCandidate")}
              >
                <span>{t("applications.viewInPipeline")}</span>
              </AppButton>
            )}
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              icon={ExternalLink}
              onClick={() => router.push(fullPageHref)}
              className="shadow-xs"
              title={t("applications.openFullPage")}
            >
              <span>{t("applications.openFullPage")}</span>
            </AppButton>
          </div>
          <MobileOverflowMenu
            size="sm"
            actions={[
              ...(onViewInPipeline
                ? [
                    {
                      id: "view-in-pipeline",
                      label: t("applications.viewInPipeline"),
                      icon: Columns3,
                      onSelect: () => {
                        onViewInPipeline(currentApp.id, currentApp.stage);
                        onClose();
                      },
                    },
                  ]
                : []),
              {
                id: "open-full",
                label: t("applications.openFullPage"),
                icon: ExternalLink,
                onSelect: () => router.push(fullPageHref),
              },
            ]}
          />
        </>
      }
    />
  );
}
