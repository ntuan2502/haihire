"use client";

import { History } from "lucide-react";
import type { NoteEditHistoryEntry } from "@haihire/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDate, type LocalizationOverrides } from "@/lib/utils";
import { useOptionalI18n } from "@/i18n/optional";
import { AppButton } from "./app-button";
import { OverlayCloseButton } from "./overlay-primitives";

export interface NoteEditHistoryDialogProps {
  isOpen: boolean;
  onClose: () => void;
  authorName: string;
  currentContent: string;
  currentUpdatedAt: string;
  history: NoteEditHistoryEntry[];
  locOverrides?: LocalizationOverrides;
}

export function NoteEditHistoryDialog({
  isOpen,
  onClose,
  authorName,
  currentContent,
  currentUpdatedAt,
  history,
  locOverrides,
}: NoteEditHistoryDialogProps) {
  const { t } = useOptionalI18n();
  const chronologicalDesc = history
    .map((entry, originalIdx) => ({ entry, originalIdx }))
    .reverse();

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex flex-col gap-0 p-0 max-h-[85dvh] sm:max-w-lg overflow-hidden rounded-xl bg-card text-card-foreground shadow-xl"
      >
        <DialogHeader className="text-left px-4 sm:px-6 py-4 border-b border-border bg-card shrink-0">
          <div className="flex items-start justify-between gap-3 min-w-0">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                <History className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="space-y-0.5 min-w-0 flex-1">
                <DialogTitle className="text-base font-semibold text-foreground leading-snug min-w-0 break-words">
                  {t("applications.notesStream.editHistoryTitle")}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground min-w-0 break-words">
                  {authorName} ·{" "}
                  {t("applications.notesStream.editHistoryCount", {
                    count: history.length,
                  })}
                </DialogDescription>
              </div>
            </div>
            <OverlayCloseButton
              primitive="dialog"
              placement="inline"
              className="-my-1"
            />
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-3">
          {/* Latest persisted version */}
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                {t("applications.notesStream.currentVersion")}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatDate(currentUpdatedAt, "standard", locOverrides)}
              </span>
            </div>
            <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap break-words">
              {currentContent}
            </p>
          </div>

          {/* Historical revisions ordered newest -> original */}
          {chronologicalDesc.map(({ entry, originalIdx }) => (
            <div
              key={`${entry.editedAt}-${originalIdx}`}
              className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full border border-border bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {originalIdx === 0
                    ? t("applications.notesStream.originalVersion")
                    : t("applications.notesStream.previousVersion", {
                        version: originalIdx + 1,
                      })}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatDate(entry.editedAt, "standard", locOverrides)}
                </span>
              </div>
              <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap break-words">
                {entry.content}
              </p>
            </div>
          ))}
        </div>

        <DialogFooter className="px-4 sm:px-6 py-3.5 border-t border-border bg-muted/30 shrink-0 flex-row justify-end">
          <AppButton type="button" variant="outline" onClick={onClose}>
            {t("common.close")}
          </AppButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
