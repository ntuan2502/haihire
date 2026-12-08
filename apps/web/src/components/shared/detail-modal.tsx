"use client";

import { useRef, type ReactNode } from "react";
import { cn } from "cn";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  OverlayCloseButton,
  createOverlayDismissGuard,
} from "./overlay-primitives";

export type DetailModalSize = "sm" | "md" | "lg" | "xl";

export const DETAIL_MODAL_SIZES: Record<DetailModalSize, string> = {
  sm: "sm:max-w-md",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
};

export interface DetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  headerActions?: ReactNode;
  footer?: ReactNode;
  size?: DetailModalSize;
  disableClose?: boolean;
  showCloseButton?: boolean;
  panelClassName?: string;
  bodyClassName?: string;
  footerClassName?: string;
  onCloseAutoFocus?: (event: Event) => void;
  children: ReactNode;
}

export function DetailModal({
  isOpen,
  onClose,
  title,
  description,
  badge,
  headerActions,
  footer,
  size = "md",
  disableClose = false,
  showCloseButton = true,
  panelClassName,
  bodyClassName,
  footerClassName,
  onCloseAutoFocus,
  children,
}: DetailModalProps) {
  const openerRef = useRef<HTMLElement | null>(null);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !disableClose) {
          onClose();
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          if (typeof document !== "undefined") {
            const active = document.activeElement;
            if (
              active instanceof HTMLElement &&
              active !== document.body &&
              !(
                event.currentTarget instanceof Node &&
                event.currentTarget.contains(active)
              )
            ) {
              openerRef.current = active;
            }
          }
        }}
        onCloseAutoFocus={(event) => {
          if (onCloseAutoFocus) {
            onCloseAutoFocus(event);
            if (event.defaultPrevented) {
              openerRef.current = null;
              return;
            }
          }
          const opener = openerRef.current;
          openerRef.current = null;
          if (opener && opener.isConnected) {
            event.preventDefault();
            opener.focus();
          }
        }}
        {...createOverlayDismissGuard({ disableClose })}
        {...(description ? {} : { "aria-describedby": undefined })}
        className={cn(
          "flex flex-col gap-0 p-0 max-h-[90dvh] overflow-hidden rounded-xl bg-card text-card-foreground shadow-xl",
          DETAIL_MODAL_SIZES[size],
          panelClassName,
        )}
      >
        <DialogHeader
          className={cn(
            "text-left px-4 sm:px-6 py-3.5 sm:py-4 border-b border-border bg-card flex-row flex-wrap sm:flex-nowrap justify-between gap-x-3 gap-y-2.5 shrink-0",
            headerActions ? "items-start sm:items-center" : "items-start",
          )}
        >
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <DialogTitle className="text-base font-semibold text-foreground leading-snug break-words">
                {title}
              </DialogTitle>
              {badge && (
                <div className="inline-flex items-center shrink-0 max-w-full">
                  {badge}
                </div>
              )}
            </div>
            {description && (
              <DialogDescription className="text-xs leading-relaxed text-muted-foreground break-words [overflow-wrap:anywhere]">
                {description}
              </DialogDescription>
            )}
          </div>

          {showCloseButton && (
            <OverlayCloseButton
              primitive="dialog"
              placement="inline"
              disabled={disableClose}
              className={cn(
                "sm:order-last",
                headerActions ? "-my-1.5 sm:my-0" : "-my-1.5",
              )}
            />
          )}

          {headerActions && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
              {headerActions}
            </div>
          )}
        </DialogHeader>

        <div
          className={cn(
            "flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5",
            bodyClassName,
          )}
        >
          {children}
        </div>

        {footer && (
          <DialogFooter
            className={cn(
              "px-4 sm:px-6 py-3.5 border-t border-border bg-muted/30 shrink-0 flex-row flex-wrap items-center justify-end gap-2",
              footerClassName,
            )}
          >
            {footer}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
