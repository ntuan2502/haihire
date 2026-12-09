"use client";

import { MessageSquare } from "lucide-react";
import { ApplicationSectionCard } from "@/components/applications/detail/application-section-card";
import { NotesStream } from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import {
  useAddApplicationNoteMutation,
  useApplicationNotes,
  useDeleteApplicationNoteMutation,
  useUpdateApplicationNoteMutation,
} from "@/hooks/use-queries";
import { useI18n } from "@/i18n";

interface ApplicationNotesStreamProps {
  applicationId: string;
  compact?: boolean;
  showHeader?: boolean;
  maxHeight?: string;
  placeholder?: string;
}

export function ApplicationNotesStream({
  applicationId,
  compact = false,
  showHeader = true,
  maxHeight,
  placeholder,
}: ApplicationNotesStreamProps) {
  const { t } = useI18n();
  const canCreateNote = useHasPermission("application:update");

  const { data: notes = [], isLoading } = useApplicationNotes(applicationId);
  const addNoteMutation = useAddApplicationNoteMutation();
  const updateNoteMutation = useUpdateApplicationNoteMutation();
  const deleteNoteMutation = useDeleteApplicationNoteMutation();

  const stream = (
    <NotesStream
      notes={notes}
      isLoading={isLoading}
      canCreateNote={canCreateNote}
      onAddNote={(content) =>
        addNoteMutation.mutateAsync({ applicationId, content })
      }
      onUpdateNote={(noteId, content) =>
        updateNoteMutation.mutateAsync({ applicationId, noteId, content })
      }
      onDeleteNote={(noteId) =>
        deleteNoteMutation.mutateAsync({ applicationId, noteId })
      }
      isAdding={addNoteMutation.isPending}
      isUpdating={updateNoteMutation.isPending}
      isDeleting={deleteNoteMutation.isPending}
      toastMessages={{
        addSuccess: t("applications.notesStream.addSuccess"),
        updateSuccess: t("applications.notesStream.updateSuccess"),
        deleteSuccess: t("applications.notesStream.deleteSuccess"),
      }}
      compact={compact}
      maxHeight={maxHeight}
      placeholder={placeholder || t("applications.notePlaceholder")}
      subtitle={t("applications.notesStream.subtitle")}
      showComposerAvatar
    />
  );

  if (!showHeader) {
    return stream;
  }

  return (
    <ApplicationSectionCard
      icon={MessageSquare}
      title={t("applications.notesStream.title")}
      statusMeta={
        isLoading ? undefined : (
          <span className="text-xs text-muted-foreground">
            {notes.length > 0
              ? t("applications.notesStream.notesCount", {
                  count: notes.length,
                })
              : t("applications.notesStream.emptyCompact")}
          </span>
        )
      }
      collapsible
      keepMounted
      testId="application-notes-section"
    >
      {stream}
    </ApplicationSectionCard>
  );
}
