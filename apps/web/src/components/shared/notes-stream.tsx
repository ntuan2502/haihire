"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  Check,
  History,
  MessageSquare,
  Pencil,
  Send,
  Trash2,
} from "lucide-react";
import {
  NOTE_CONTENT_MAX_LENGTH,
  formatNumberWithSeparators,
  parseNoteEditHistory,
  type NoteEditHistoryEntry,
} from "@haihire/shared";
import { useLocalization } from "@/components/providers";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { getOrgRoleBadgeClass, getOrgRoleLabel } from "@/lib/roles";
import { toast } from "@/lib/toast";
import { formatDate, formatRelativeTime } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { AppButton } from "./app-button";
import { CharacterCount } from "./field-character-count";
import { NoteEditHistoryDialog } from "./note-edit-history-dialog";
import { UserAvatar } from "./user-avatar";

export interface NotesStreamItem {
  id: string;
  content: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  authorAvatarUrl?: string | null;
  isEdited: boolean;
  editHistory?: NoteEditHistoryEntry[] | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotesStreamToastMessages {
  addSuccess: string;
  updateSuccess: string;
  deleteSuccess: string;
}

export interface NotesStreamProps {
  notes: NotesStreamItem[];
  isLoading: boolean;
  canCreateNote: boolean;
  onAddNote: (content: string) => Promise<unknown>;
  onUpdateNote: (noteId: string, content: string) => Promise<unknown>;
  onDeleteNote: (noteId: string) => Promise<unknown>;
  isAdding: boolean;
  isUpdating: boolean;
  isDeleting: boolean;
  toastMessages: NotesStreamToastMessages;
  compact?: boolean;
  maxHeight?: string;
  placeholder?: string;
  subtitle?: string;
  showComposerAvatar?: boolean;
}

function autoResizeTextarea(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  if (el.scrollHeight > 0) {
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }
}

/**
 * Shared internal notes composer and chronological activity stream used by
 * both candidate and application detail views.
 */
export function NotesStream({
  notes,
  isLoading,
  canCreateNote,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  isAdding,
  isUpdating,
  isDeleting,
  toastMessages,
  compact = false,
  maxHeight,
  placeholder,
  subtitle,
  showComposerAvatar = false,
}: NotesStreamProps) {
  const { t, locale } = useI18n();
  const { localization, isConfigured } = useLocalization();
  const { user } = useAuth();

  const locOverrides = isConfigured
    ? { ...localization, defaultLanguage: locale }
    : locale
      ? { defaultLanguage: locale }
      : undefined;

  const [composerContent, setComposerContent] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [historyNote, setHistoryNote] = useState<NotesStreamItem | null>(null);

  const composerTextareaRef = useRef<HTMLTextAreaElement>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = composerTextareaRef.current;
    if (!el) return;
    if (!composerContent) {
      el.style.height = "";
      return;
    }
    autoResizeTextarea(el);
  }, [composerContent, isFocused]);

  useEffect(() => {
    if (editingNoteId && editTextareaRef.current) {
      editTextareaRef.current.focus();
      const len = editTextareaRef.current.value.length;
      editTextareaRef.current.setSelectionRange(len, len);
      autoResizeTextarea(editTextareaRef.current);
    }
  }, [editingNoteId]);

  const handleCreateNote = async () => {
    const trimmed = composerContent.trim();
    if (!trimmed || isAdding) return;
    if (trimmed.length > NOTE_CONTENT_MAX_LENGTH) {
      toast.error(
        t("validation.maxLength", {
          max: formatNumberWithSeparators(NOTE_CONTENT_MAX_LENGTH, { locale }),
        }),
      );
      return;
    }

    try {
      await onAddNote(trimmed);
      toast.success(toastMessages.addSuccess);
      setComposerContent("");
      setIsFocused(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err, t));
    }
  };

  const handleStartEdit = (note: NotesStreamItem) => {
    setEditingNoteId(note.id);
    setEditContent(note.content);
    setDeleteConfirmId(null);
  };

  const handleCancelEdit = () => {
    setEditingNoteId(null);
    setEditContent("");
  };

  const handleSaveEdit = async (noteId: string) => {
    const trimmed = editContent.trim();
    if (!trimmed || isUpdating) return;
    if (trimmed.length > NOTE_CONTENT_MAX_LENGTH) {
      toast.error(
        t("validation.maxLength", {
          max: formatNumberWithSeparators(NOTE_CONTENT_MAX_LENGTH, { locale }),
        }),
      );
      return;
    }

    try {
      await onUpdateNote(noteId, trimmed);
      toast.success(toastMessages.updateSuccess);
      setEditingNoteId(null);
      setEditContent("");
    } catch (err) {
      toast.error(getApiErrorMessage(err, t));
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (isDeleting) return;

    try {
      await onDeleteNote(noteId);
      toast.success(toastMessages.deleteSuccess);
      setDeleteConfirmId(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, t));
    }
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      void handleCreateNote();
    }
  };

  const handleEditKeyDown = (
    e: KeyboardEvent<HTMLTextAreaElement>,
    noteId: string,
  ) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      void handleSaveEdit(noteId);
    } else if (e.key === "Escape") {
      e.preventDefault();
      handleCancelEdit();
    }
  };

  const canEditNote = (note: NotesStreamItem) => {
    if (!user) return false;
    return note.authorId === user.id;
  };

  const canDeleteNote = (note: NotesStreamItem) => {
    if (!user) return false;
    return Boolean(
      note.authorId === user.id || user.role === "ADMIN" || user.isOwner,
    );
  };

  const currentAuthorName = user?.name || t("common.unknownUserFallback");

  return (
    <div className="space-y-4 font-sans">
      {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}

      {canCreateNote && (
        <div
          className={`rounded-xl border transition-colors duration-200 bg-card text-card-foreground p-3 ${
            isFocused || composerContent
              ? "border-ring shadow-sm ring-2 ring-ring/20"
              : "border-border shadow-2xs hover:border-input"
          }`}
        >
          <div className={showComposerAvatar ? "flex gap-2.5" : ""}>
            {showComposerAvatar && (
              <UserAvatar
                name={currentAuthorName}
                avatarUrl={user?.avatarUrl}
                size="sm"
                decorative
              />
            )}

            <div className="flex-1 min-w-0">
              <textarea
                ref={composerTextareaRef}
                rows={isFocused || composerContent ? 3 : compact ? 1 : 2}
                maxLength={NOTE_CONTENT_MAX_LENGTH}
                value={composerContent}
                onChange={(e) => setComposerContent(e.target.value)}
                onFocus={() => setIsFocused(true)}
                onKeyDown={handleComposerKeyDown}
                placeholder={
                  placeholder || t("applications.notesStream.placeholder")
                }
                className="w-full text-sm text-foreground placeholder:text-muted-foreground bg-transparent resize-none border-0 focus:outline-none focus:ring-0 leading-relaxed"
              />

              {(isFocused || composerContent.length > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 mt-2 border-t border-border">
                  <div className="flex items-center gap-2">
                    <CharacterCount
                      count={composerContent.length}
                      max={NOTE_CONTENT_MAX_LENGTH}
                    />
                    <span className="text-xs text-muted-foreground hidden sm:inline">
                      · {t("applications.notesStream.keyboardHint")}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 ml-auto">
                    <AppButton
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setComposerContent("");
                        setIsFocused(false);
                      }}
                      disabled={isAdding}
                      className="px-3"
                    >
                      {t("common.cancel")}
                    </AppButton>
                    <AppButton
                      type="button"
                      size="xs"
                      icon={Send}
                      pending={isAdding}
                      onClick={handleCreateNote}
                      disabled={!composerContent.trim()}
                      className="px-3 font-semibold shadow-2xs"
                    >
                      {isAdding
                        ? t("common.saving")
                        : t("applications.notesStream.addNote")}
                    </AppButton>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div
        className={`space-y-3 ${
          maxHeight ? `overflow-y-auto pr-1 ${maxHeight}` : ""
        }`}
      >
        {isLoading ? (
          <div className="space-y-2" aria-busy="true">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="rounded-xl border border-border bg-card p-3"
              >
                <div className="flex items-center gap-2 mb-2">
                  <Skeleton className="h-8 w-8 rounded-full" />
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-16" />
                </div>
                <Skeleton className="h-3 w-3/4" />
              </div>
            ))}
          </div>
        ) : notes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center bg-muted/40">
            <MessageSquare className="h-8 w-8 text-muted-foreground/50 mx-auto mb-2" />
            <p className="text-xs font-semibold text-muted-foreground">
              {compact
                ? t("applications.notesStream.emptyCompact")
                : t("applications.notesStream.empty")}
            </p>
          </div>
        ) : (
          notes.map((note) => {
            const isEditing = editingNoteId === note.id;
            const isConfirmingDelete = deleteConfirmId === note.id;
            const userCanEdit = canEditNote(note);
            const userCanDelete = canDeleteNote(note);
            const parsedHistory = parseNoteEditHistory(note.editHistory);
            const roleLabel = getOrgRoleLabel(note.authorRole, t);
            const roleBadgeClass = getOrgRoleBadgeClass(note.authorRole);

            return (
              <div
                key={note.id}
                className="group relative rounded-xl border border-border bg-card text-card-foreground p-3.5 shadow-2xs hover:shadow-xs transition-colors duration-150"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserAvatar
                      name={note.authorName}
                      avatarUrl={
                        note.authorAvatarUrl !== undefined
                          ? note.authorAvatarUrl
                          : note.authorId === user?.id
                            ? user?.avatarUrl
                            : null
                      }
                      size="sm"
                      decorative
                    />
                    <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-foreground truncate">
                        {note.authorName}
                      </span>
                      <span
                        className={`text-xs font-bold px-1.5 py-0.5 rounded-md border ${roleBadgeClass}`}
                      >
                        {roleLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-auto text-xs text-muted-foreground">
                    {note.isEdited &&
                      (parsedHistory.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setHistoryNote(note)}
                          aria-label={t(
                            "applications.notesStream.viewEditHistory",
                          )}
                          title={t("applications.notesStream.viewEditHistory")}
                          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline underline-offset-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                        >
                          <History
                            className="h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{t("applications.notesStream.edited")}</span>
                        </button>
                      ) : (
                        <span
                          className="text-muted-foreground"
                          title={formatDate(
                            note.updatedAt,
                            "standard",
                            locOverrides,
                          )}
                        >
                          {t("applications.notesStream.edited")}
                        </span>
                      ))}
                    <span
                      title={formatDate(
                        note.createdAt,
                        "standard",
                        locOverrides,
                      )}
                    >
                      {formatRelativeTime(note.createdAt, locOverrides)}
                    </span>

                    {(userCanEdit || userCanDelete) &&
                      !isEditing &&
                      !isConfirmingDelete && (
                        <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity ml-1">
                          {userCanEdit && (
                            <AppButton
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              icon={Pencil}
                              onClick={() => handleStartEdit(note)}
                              className="text-muted-foreground hover:text-primary hover:bg-primary/10"
                              aria-label={t("common.edit")}
                              title={t("common.edit")}
                            />
                          )}
                          {userCanDelete && (
                            <AppButton
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              icon={Trash2}
                              onClick={() => {
                                setDeleteConfirmId(note.id);
                                setEditingNoteId(null);
                              }}
                              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                              aria-label={t("common.delete")}
                              title={t("common.delete")}
                            />
                          )}
                        </div>
                      )}
                  </div>
                </div>

                {isConfirmingDelete && (
                  <div className="my-2.5 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                      {t("applications.notesStream.deleteConfirm")}
                    </p>
                    <div className="flex items-center justify-end self-end sm:self-auto gap-1.5 shrink-0">
                      <AppButton
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setDeleteConfirmId(null)}
                        disabled={isDeleting}
                        className="px-2 text-xs text-muted-foreground hover:bg-background"
                      >
                        {t("common.cancel")}
                      </AppButton>
                      <AppButton
                        type="button"
                        variant="destructive"
                        size="xs"
                        icon={Trash2}
                        pending={isDeleting}
                        onClick={() => handleDeleteNote(note.id)}
                        className="text-xs font-bold shadow-2xs"
                      >
                        {t("common.delete")}
                      </AppButton>
                    </div>
                  </div>
                )}

                {isEditing ? (
                  <div className="pt-2.5 space-y-2">
                    <textarea
                      ref={editTextareaRef}
                      maxLength={NOTE_CONTENT_MAX_LENGTH}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      onKeyDown={(e) => handleEditKeyDown(e, note.id)}
                      className="w-full text-sm text-foreground bg-muted/40 border border-input rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-ring/20 leading-relaxed resize-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CharacterCount
                          count={editContent.length}
                          max={NOTE_CONTENT_MAX_LENGTH}
                        />
                        <span className="hidden sm:inline text-xs text-muted-foreground">
                          · {t("applications.notesStream.keyboardHint")}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 ml-auto">
                        <AppButton
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={handleCancelEdit}
                          disabled={isUpdating}
                        >
                          {t("common.cancel")}
                        </AppButton>
                        <AppButton
                          type="button"
                          size="xs"
                          icon={Check}
                          pending={isUpdating}
                          onClick={() => handleSaveEdit(note.id)}
                          disabled={
                            !editContent.trim() ||
                            editContent.trim() === note.content.trim()
                          }
                          className="font-semibold shadow-2xs"
                        >
                          {t("applications.notesStream.save")}
                        </AppButton>
                      </div>
                    </div>
                  </div>
                ) : (
                  !isConfirmingDelete && (
                    <div className="pt-2 text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap break-words">
                      {note.content}
                    </div>
                  )
                )}
              </div>
            );
          })
        )}
      </div>

      {historyNote && (
        <NoteEditHistoryDialog
          isOpen={true}
          onClose={() => setHistoryNote(null)}
          authorName={historyNote.authorName}
          currentContent={historyNote.content}
          currentUpdatedAt={historyNote.updatedAt}
          history={parseNoteEditHistory(historyNote.editHistory)}
          locOverrides={locOverrides}
        />
      )}
    </div>
  );
}
