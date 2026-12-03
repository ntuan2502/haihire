"use client";

import type {
  ChangeEvent,
  ComponentType,
  DragEvent,
  ReactNode,
  RefObject,
} from "react";
import { FileText, UploadCloud, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FileUploadDropzoneProps {
  id: string;
  fileInputRef: RefObject<HTMLInputElement | null>;
  accept: string;
  selectedFile: File | null;
  isDragging?: boolean;
  emptyTitle: ReactNode;
  emptyHint: ReactNode;
  selectedMeta: ReactNode;
  selectedIcon?: ComponentType<{ className?: string }>;
  inputAriaLabel: string;
  removeAriaLabel: string;
  required?: boolean;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
  removeDisabled?: boolean;
  inputTestId?: string;
  removeTestId?: string;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onDragOver: (e: DragEvent) => void;
  onDragLeave?: () => void;
  onDrop: (e: DragEvent) => void;
  onRemoveFile: () => void;
  selectedFooter?: ReactNode;
  className?: string;
}

/**
 * Reusable file upload dropzone combining the centered `/careers`-styled empty
 * state with the centered emerald `/candidates/new` selected card and matching
 * minimum height to prevent layout jump.
 */
export function FileUploadDropzone({
  id,
  fileInputRef,
  accept,
  selectedFile,
  isDragging = false,
  emptyTitle,
  emptyHint,
  selectedMeta,
  selectedIcon: SelectedIcon = FileText,
  inputAriaLabel,
  removeAriaLabel,
  required,
  invalid,
  describedBy,
  disabled = false,
  removeDisabled = false,
  inputTestId,
  removeTestId,
  onFileChange,
  onDragOver,
  onDragLeave,
  onDrop,
  onRemoveFile,
  selectedFooter,
  className,
}: FileUploadDropzoneProps) {
  return (
    <div className={className}>
      <input
        id={id}
        ref={fileInputRef}
        type="file"
        accept={accept}
        data-testid={inputTestId}
        disabled={disabled}
        aria-label={inputAriaLabel}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={onFileChange}
        className="sr-only peer"
      />

      {selectedFile ? (
        <div
          onDragOver={disabled ? undefined : onDragOver}
          onDragLeave={disabled ? undefined : onDragLeave}
          onDrop={disabled ? undefined : onDrop}
          className={cn(
            "relative flex min-h-40 flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:border-primary",
            isDragging
              ? "border-primary bg-accent/50"
              : "border-emerald-300 bg-emerald-50/30 dark:border-emerald-900/40 dark:bg-emerald-950/20",
          )}
        >
          <button
            type="button"
            data-testid={removeTestId}
            disabled={disabled || removeDisabled}
            onClick={onRemoveFile}
            aria-label={removeAriaLabel}
            title={removeAriaLabel}
            className="absolute top-2.5 right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-accent cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <div className="flex flex-col items-center justify-center space-y-2 w-full max-w-full">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 shrink-0">
              <SelectedIcon className="h-5 w-5" aria-hidden="true" />
            </div>

            <p className="text-xs font-semibold text-foreground break-words [overflow-wrap:anywhere] max-w-full px-7">
              {selectedFile.name}
            </p>

            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex flex-wrap items-center justify-center gap-1 font-medium">
              {selectedMeta}
            </p>

            {selectedFooter && (
              <div className="flex flex-col items-center gap-1.5 pt-1">
                {selectedFooter}
              </div>
            )}
          </div>
        </div>
      ) : (
        <label
          htmlFor={id}
          onDragOver={disabled ? undefined : onDragOver}
          onDragLeave={disabled ? undefined : onDragLeave}
          onDrop={disabled ? undefined : onDrop}
          className={cn(
            "flex min-h-40 flex-col items-center justify-center gap-2.5 p-5 rounded-xl border-2 border-dashed bg-muted/30 text-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:border-primary focus-within:ring-2 focus-within:ring-ring focus-within:border-primary",
            disabled
              ? "cursor-not-allowed opacity-80 pointer-events-none border-border"
              : isDragging
                ? "cursor-pointer border-primary bg-primary/5"
                : "cursor-pointer border-border hover:border-primary",
          )}
        >
          <div className="h-10 w-10 rounded-lg bg-background border border-border flex items-center justify-center shrink-0">
            <UploadCloud
              className="h-5 w-5 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
          <div className="space-y-1 max-w-md">
            <p className="text-xs font-semibold text-foreground">
              {emptyTitle}
            </p>
            <p className="text-[11px] text-muted-foreground">{emptyHint}</p>
          </div>
        </label>
      )}
    </div>
  );
}
