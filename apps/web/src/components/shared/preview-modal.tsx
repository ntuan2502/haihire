"use client";

import { useState, type ReactNode } from "react";
import { X, Maximize2, Minimize2 } from "lucide-react";
import { cn } from "cn";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { AppButton } from "./app-button";
import {
  MobileOverflowMenu,
  type MobileOverflowAction,
} from "./mobile-overflow-menu";
import { createOverlayDismissGuard } from "./overlay-primitives";
import { useOptionalI18n } from "@/i18n/optional";

export type PreviewModalSize = "lg" | "xl" | "full";

export const PREVIEW_MODAL_SIZES: Record<PreviewModalSize, string> = {
  lg: "sm:max-w-4xl",
  xl: "sm:max-w-6xl",
  full: "sm:max-w-[96vw]",
};

export interface PreviewModalContext {
  isMaximized: boolean;
  toggleMaximize: () => void;
}

export interface PreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  headerActions?: ReactNode | ((context: PreviewModalContext) => ReactNode);
  mobileHeaderActions?:
    | MobileOverflowAction[]
    | ((context: PreviewModalContext) => MobileOverflowAction[]);
  allowMaximize?: boolean;
  size?: PreviewModalSize;
  height?: string;
  panelClassName?: string;
  headerClassName?: string;
  contentClassName?: string;
  children: ReactNode | ((context: PreviewModalContext) => ReactNode);
}

export function PreviewModal({
  isOpen,
  onClose,
  title,
  description,
  badge,
  headerActions,
  mobileHeaderActions,
  allowMaximize = true,
  size = "xl",
  height = "h-[90dvh]",
  panelClassName,
  headerClassName,
  contentClassName,
  children,
}: PreviewModalProps) {
  const { t } = useOptionalI18n();
  const [isMaximized, setIsMaximized] = useState(false);

  const toggleMaximize = () => {
    setIsMaximized((prev) => !prev);
  };

  const modalContext: PreviewModalContext = {
    isMaximized,
    toggleMaximize,
  };

  const resolvedMobileActions =
    typeof mobileHeaderActions === "function"
      ? mobileHeaderActions(modalContext)
      : mobileHeaderActions;
  const hasMobileOverflow = Boolean(
    resolvedMobileActions && resolvedMobileActions.length > 0,
  );

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setIsMaximized(false);
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        {...createOverlayDismissGuard()}
        {...(description ? {} : { "aria-describedby": undefined })}
        className={cn(
          "flex flex-col gap-0 p-0 max-h-[90dvh] overflow-hidden rounded-xl bg-card text-card-foreground shadow-xl",
          PREVIEW_MODAL_SIZES[size],
          height,
          panelClassName,
          // Keep maximize classes last so panelClassName cannot override fullscreen
          isMaximized &&
            "fixed inset-0 top-0 left-0 translate-x-0 translate-y-0 w-screen h-dvh max-w-none sm:max-w-none max-h-none rounded-none border-0",
        )}
      >
        <DialogHeader
          className={cn(
            "px-4 sm:px-6 py-3 sm:py-3.5 border-b border-border bg-card flex-row items-center justify-between gap-2 sm:gap-3 flex-wrap shrink-0",
            headerClassName,
          )}
        >
          <div className="space-y-0.5 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <DialogTitle className="text-sm sm:text-base font-semibold text-foreground leading-tight truncate">
                {title}
              </DialogTitle>
              {badge && (
                <div className="inline-flex items-center shrink-0">{badge}</div>
              )}
            </div>
            {description && (
              <DialogDescription className="text-xs text-muted-foreground truncate">
                {description}
              </DialogDescription>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 sm:order-last">
            {hasMobileOverflow && (
              <MobileOverflowMenu size="sm" actions={resolvedMobileActions!} />
            )}

            {allowMaximize && (
              <AppButton
                type="button"
                variant="ghost"
                size="icon-sm"
                icon={isMaximized ? Minimize2 : Maximize2}
                onClick={toggleMaximize}
                className={cn(
                  "text-muted-foreground hover:text-foreground shrink-0",
                  hasMobileOverflow && "hidden sm:inline-flex",
                )}
                aria-label={
                  isMaximized ? t("common.restore") : t("common.maximize")
                }
                title={isMaximized ? t("common.restore") : t("common.maximize")}
              />
            )}

            <AppButton
              type="button"
              variant="ghost"
              size="icon-sm"
              icon={X}
              onClick={() => handleOpenChange(false)}
              className="text-muted-foreground hover:text-foreground shrink-0"
              aria-label={t("common.close")}
            />
          </div>

          {headerActions && (
            <div
              className={cn(
                hasMobileOverflow ? "hidden sm:flex" : "flex",
                "flex-wrap items-center justify-end gap-1.5 max-w-full w-full sm:w-auto sm:ml-auto",
              )}
            >
              {typeof headerActions === "function"
                ? headerActions(modalContext)
                : headerActions}
            </div>
          )}
        </DialogHeader>

        <div
          className={cn(
            "flex-1 min-h-0 overflow-hidden flex flex-col",
            contentClassName,
          )}
        >
          {typeof children === "function" ? children(modalContext) : children}
        </div>
      </DialogContent>
    </Dialog>
  );
}
