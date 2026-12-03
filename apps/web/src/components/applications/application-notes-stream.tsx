"use client";

import { useState, useRef, useEffect } from "react";
import { MessageSquare, Send, Pencil, Trash2, Check } from "lucide-react";
import { toast } from "@/lib/toast";
import { useAuth } from "@/context/auth-context";
import { useHasPermission } from "@/hooks/use-has-permission";
import {
  useApplicationNotes,
  useAddApplicationNoteMutation,
  useUpdateApplicationNoteMutation,
  useDeleteApplicationNoteMutation,
} from "@/hooks/use-queries";
import { getInitials, formatRelativeTime, formatDate } from "@/lib/utils";
import { getApiErrorMessage } from "@/lib/api-error";
import { getOrgRoleBadgeClass, getOrgRoleLabel } from "@/lib/roles";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers";
import { AppButton } from "@/components/shared";
import { ApplicationSectionCard } from "@/components/applications/detail/application-section-card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ApplicationNote } from "@/types";

interface ApplicationNotesStreamProps {
  applicationId: string;
  compact?: boolean;
  showHeader?: boolean;
  maxHeight?: string;
  placeholder?: string;
}

function getAvatarBg(name: string) {
  const colors = [
    "bg-sky-600 text-white",
    "bg-violet-600 text-white",
    "bg-emerald-600 text-white",
    "bg-amber-600 text-white",
    "bg-rose-600 text-white",
    "bg-teal-600 text-white",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

export function ApplicationNotesStream({
  applicationId,
  compact = false,
  showHeader = true,
  maxHeight,
  placeholder,
}: ApplicationNotesStreamProps) {
  const { t, locale } = useI18n();
  const { localization } = useLocalization();
  const { user } = useAuth();
  const canCreateNote = useHasPermission("application:update");

  const { data: notes = [], isLoading } = useApplicationNotes(applicationId);
  const addNoteMutation = useAddApplicationNoteMutation();
  const updateNoteMutation = useUpdateApplicationNoteMutation();
  const deleteNoteMutation = useDeleteApplicationNoteMutation();

  const [composerContent, setComposerContent] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);

  const composerTextareaRef = useRef<HTMLTextAreaElement>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editingNoteId && editTextareaRef.current) {
      editTextareaRef.current.focus();
      editTextareaRef.current.setSelectionRange(
        editTextareaRef.current.value.length,
        editTextareaRef.current.value.length,
      );
    }
  }, [editingNoteId]);

  const handleAddNote = async () => {
    const trimmed = composerContent.trim();
    if (!trimmed || addNoteMutation.isPending) return;

    try {
      await addNoteMutation.mutateAsync({
        applicationId,
        content: trimmed,
      });
      toast.success(t("applications.notesStream.addSuccess"));
      setComposerContent("");
      setIsFocused(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err, t));
    }
  };

  const handleStartEdit = (note: ApplicationNote) => {
    setEditingNoteId(note.id);
    setEditContent(note.content);
    setDeletingNoteId(null);
  };

  const handleCancelEdit = () => {
    setEditingNoteId(null);
    setEditContent("");
  };

  const handleSaveEdit = async (noteId: string) => {
    const trimmed = editContent.trim();
    if (!trimmed || updateNoteMutation.isPending) return;

    try {
      await updateNoteMutation.mutateAsync({
        applicationId,
        noteId,
        content: trimmed,
      });
      toast.success(t("applications.notesStream.updateSuccess"));
      setEditingNoteId(null);
      setEditContent("");
    } catch (err) {
      toast.error(getApiErrorMessage(err, t));
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (deleteNoteMutation.isPending) return;

    try {
      await deleteNoteMutation.mutateAsync({
        applicationId,
        noteId,
      });
      toast.success(t("applications.notesStream.deleteSuccess"));
      setDeletingNoteId(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, t));
    }
  };

  const canManageNote = (note: ApplicationNote) => {
    if (!user) return false;
    if (user.role === "ADMIN") return true;
    return note.authorId === user.id;
  };

  const notesBody = (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        {t("applications.notesStream.subtitle")}
      </p>

      {/* Trello-Style Composer */}
      {canCreateNote && (
        <div className="rounded-xl border border-border bg-background/40 p-3 shadow-2xs transition-colors duration-200 focus-within:border-ring focus-within:bg-background focus-within:ring-2 focus-within:ring-ring/20">
          <div className="flex gap-2.5">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold shadow-2xs ${getAvatarBg(
                user?.name || t("common.unknownUserFallback"),
              )}`}
            >
              {getInitials(user?.name || t("common.unknownUserFallback"))}
            </div>

            <div className="flex-1 min-w-0 space-y-2">
              <textarea
                ref={composerTextareaRef}
                rows={isFocused || composerContent ? 3 : compact ? 1 : 2}
                value={composerContent}
                onChange={(e) => setComposerContent(e.target.value)}
                onFocus={() => setIsFocused(true)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    handleAddNote();
                  }
                }}
                placeholder={placeholder || t("applications.notePlaceholder")}
                className="w-full resize-none bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden"
              />

              {(isFocused || composerContent.trim().length > 0) && (
                <div className="flex flex-wrap items-center justify-end sm:justify-between gap-2 pt-1 border-t border-border">
                  <span className="hidden sm:inline text-[10px] text-muted-foreground">
                    {t("applications.notesStream.keyboardHint")}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <AppButton
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setComposerContent("");
                        setIsFocused(false);
                      }}
                      className="text-muted-foreground hover:text-foreground whitespace-nowrap shrink-0"
                    >
                      {t("common.cancel")}
                    </AppButton>

                    <AppButton
                      type="button"
                      size="xs"
                      icon={Send}
                      pending={addNoteMutation.isPending}
                      disabled={!composerContent.trim()}
                      onClick={handleAddNote}
                      className="px-3 font-semibold shadow-xs whitespace-nowrap shrink-0"
                    >
                      {addNoteMutation.isPending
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

      {/* Notes Stream / Feed */}
      <div
        className={`space-y-2.5 ${
          maxHeight ? `overflow-y-auto pr-1 ${maxHeight}` : ""
        }`}
      >
        {isLoading && (
          <div className="space-y-2" aria-busy="true">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="rounded-xl border border-border bg-card p-3"
              >
                <div className="flex items-center gap-2 mb-2">
                  <Skeleton className="h-6 w-6 rounded-full" />
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-16" />
                </div>
                <Skeleton className="h-3 w-3/4" />
              </div>
            ))}
          </div>
        )}

        {!isLoading && notes.length === 0 && (
          <div className="rounded-xl border border-border bg-background/40 px-4 py-3.5 text-xs sm:text-sm text-muted-foreground leading-relaxed">
            {compact
              ? t("applications.notesStream.emptyCompact")
              : t("applications.notesStream.empty")}
          </div>
        )}

        {!isLoading &&
          notes.map((note) => {
            const isEditing = editingNoteId === note.id;
            const isDeleting = deletingNoteId === note.id;
            const roleLabel = getOrgRoleLabel(note.authorRole, t);
            const roleBadgeClass = getOrgRoleBadgeClass(note.authorRole);
            const userCanManage = canManageNote(note);

            return (
              <div
                key={note.id}
                className="group relative rounded-xl border border-border bg-background/40 text-card-foreground p-3.5 transition-colors hover:border-ring/50"
              >
                <div className="flex items-start gap-2.5">
                  {/* Author Avatar */}
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold shadow-2xs mt-0.5 ${getAvatarBg(
                      note.authorName,
                    )}`}
                  >
                    {getInitials(note.authorName)}
                  </div>

                  <div className="flex-1 min-w-0">
                    {/* Header Row */}
                    <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-foreground">
                          {note.authorName}
                        </span>

                        <span
                          className={`inline-flex items-center px-1.5 py-0.2 rounded-sm border text-[10px] font-medium ${roleBadgeClass}`}
                        >
                          {roleLabel}
                        </span>

                        <span
                          className="text-[10px] text-muted-foreground cursor-default"
                          title={formatDate(note.createdAt, "standard", {
                            ...localization,
                            defaultLanguage: locale,
                          })}
                        >
                          •{" "}
                          {formatRelativeTime(note.createdAt, {
                            ...localization,
                            defaultLanguage: locale,
                          })}
                        </span>

                        {note.isEdited && (
                          <span className="text-[10px] text-muted-foreground">
                            {t("applications.notesStream.edited")}
                          </span>
                        )}
                      </div>

                      {/* Note Actions */}
                      {userCanManage && !isEditing && (
                        <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(note)}
                            aria-label={t("common.edit")}
                            title={t("common.edit")}
                            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeletingNoteId(note.id)}
                            aria-label={t("common.delete")}
                            title={t("common.delete")}
                            className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Inline Delete Confirmation */}
                    {isDeleting && (
                      <div className="my-2 p-2.5 rounded-lg bg-rose-50/80 border border-rose-200 dark:bg-rose-950/30 dark:border-rose-900/40 text-xs space-y-2">
                        <p className="text-rose-700 dark:text-rose-300 font-medium">
                          {t("applications.notesStream.deleteConfirm")}
                        </p>
                        <div className="flex items-center justify-end gap-1.5">
                          <AppButton
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setDeletingNoteId(null)}
                            className="px-2 text-[11px]"
                          >
                            {t("common.cancel")}
                          </AppButton>
                          <AppButton
                            type="button"
                            variant="destructive"
                            size="xs"
                            icon={Trash2}
                            pending={deleteNoteMutation.isPending}
                            onClick={() => handleDeleteNote(note.id)}
                            className="px-2 text-[11px]"
                          >
                            {t("common.delete")}
                          </AppButton>
                        </div>
                      </div>
                    )}

                    {/* Inline Edit Form */}
                    {isEditing ? (
                      <div className="space-y-2 mt-1.5">
                        <textarea
                          ref={editTextareaRef}
                          rows={3}
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          onKeyDown={(e) => {
                            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                              e.preventDefault();
                              handleSaveEdit(note.id);
                            } else if (e.key === "Escape") {
                              handleCancelEdit();
                            }
                          }}
                          className="w-full text-xs p-2.5 rounded-md border border-ring bg-background focus:outline-hidden ring-2 ring-ring/20 resize-none text-foreground"
                        />
                        <div className="flex flex-wrap items-center justify-end sm:justify-between gap-2">
                          <span className="hidden sm:inline text-[10px] text-muted-foreground">
                            {t("applications.notesStream.keyboardHint")}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <AppButton
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={handleCancelEdit}
                              className="px-2 text-muted-foreground hover:text-foreground whitespace-nowrap shrink-0"
                            >
                              {t("common.cancel")}
                            </AppButton>
                            <AppButton
                              type="button"
                              size="xs"
                              icon={Check}
                              pending={updateNoteMutation.isPending}
                              disabled={!editContent.trim()}
                              onClick={() => handleSaveEdit(note.id)}
                              className="font-semibold shadow-2xs whitespace-nowrap shrink-0"
                            >
                              {t("applications.notesStream.save")}
                            </AppButton>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Display Note Body */
                      !isDeleting && (
                        <p className="text-xs text-foreground/90 whitespace-pre-wrap break-words leading-relaxed">
                          {note.content}
                        </p>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );

  if (!showHeader) {
    return notesBody;
  }

  return (
    <ApplicationSectionCard
      icon={MessageSquare}
      title={t("applications.notesStream.title")}
      statusMeta={
        <span className="text-xs text-muted-foreground">
          {notes.length > 0
            ? t("applications.notesStream.notesCount", { count: notes.length })
            : t("applications.notesStream.emptyCompact")}
        </span>
      }
      collapsible
      testId="application-notes-section"
    >
      {notesBody}
    </ApplicationSectionCard>
  );
}
