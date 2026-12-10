"use client";

import { MessageSquare } from "lucide-react";
import { NotesStream } from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import {
  useAddCandidateNoteMutation,
  useCandidateNotes,
  useDeleteCandidateNoteMutation,
  useUpdateCandidateNoteMutation,
} from "@/hooks/use-queries";
import { useI18n } from "@/i18n";

interface CandidateNotesStreamProps {
  candidateId: string;
  compact?: boolean;
  showHeader?: boolean;
  maxHeight?: string;
  placeholder?: string;
}

export function CandidateNotesStream({
  candidateId,
  compact = false,
  showHeader = true,
  maxHeight,
  placeholder,
}: CandidateNotesStreamProps) {
  const { t } = useI18n();
  const canCreateNote = useHasPermission("candidate:update");

  const { data: notes = [], isLoading } = useCandidateNotes(candidateId);
  const addNoteMutation = useAddCandidateNoteMutation();
  const updateNoteMutation = useUpdateCandidateNoteMutation();
  const deleteNoteMutation = useDeleteCandidateNoteMutation();

  return (
    <div className="space-y-4 font-sans">
      {showHeader && (
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {t("candidates.notesTitle")}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t("applications.notesStream.subtitle")}
              </p>
            </div>
          </div>
          {notes.length > 0 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-secondary text-secondary-foreground">
              {notes.length}
            </span>
          )}
        </div>
      )}

      <NotesStream
        notes={notes}
        isLoading={isLoading}
        canCreateNote={canCreateNote}
        onAddNote={(content) =>
          addNoteMutation.mutateAsync({ candidateId, content })
        }
        onUpdateNote={(noteId, content) =>
          updateNoteMutation.mutateAsync({ candidateId, noteId, content })
        }
        onDeleteNote={(noteId) =>
          deleteNoteMutation.mutateAsync({ candidateId, noteId })
        }
        isAdding={addNoteMutation.isPending}
        isUpdating={updateNoteMutation.isPending}
        isDeleting={deleteNoteMutation.isPending}
        toastMessages={{
          addSuccess: t("candidates.noteAddSuccess"),
          updateSuccess: t("candidates.noteUpdateSuccess"),
          deleteSuccess: t("candidates.noteDeleteSuccess"),
        }}
        compact={compact}
        maxHeight={maxHeight}
        placeholder={placeholder}
        showComposerAvatar
      />
    </div>
  );
}
