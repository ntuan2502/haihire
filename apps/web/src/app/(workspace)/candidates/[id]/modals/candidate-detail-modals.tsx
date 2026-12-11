"use client";

import { ApplyToJobModal } from "@/components/candidates/apply-to-job-modal";
import { DeleteCandidateModal } from "@/components/candidates/delete-candidate-modal";
import { DeleteDocumentModal } from "@/components/candidates/delete-document-modal";
import type { Candidate, Application, CandidateDocument } from "@/types";

interface CandidateDetailModalsProps {
  candidate: Candidate | null | undefined;
  candidateName: string;
  candidateApps: Application[];
  applyModalOpen: boolean;
  setApplyModalOpen: (open: boolean) => void;
  isDeleteModalOpen: boolean;
  setIsDeleteModalOpen: (open: boolean) => void;
  isDeletingCandidate: boolean;
  onConfirmDeleteCandidate: () => void;
  docToDelete: CandidateDocument | null;
  setDocToDelete: (doc: CandidateDocument | null) => void;
  isDeletingDoc: boolean;
  onConfirmDeleteDoc: () => void;
}

export function CandidateDetailModals({
  candidate,
  candidateName,
  candidateApps,
  applyModalOpen,
  setApplyModalOpen,
  isDeleteModalOpen,
  setIsDeleteModalOpen,
  isDeletingCandidate,
  onConfirmDeleteCandidate,
  docToDelete,
  setDocToDelete,
  isDeletingDoc,
  onConfirmDeleteDoc,
}: CandidateDetailModalsProps) {
  return (
    <>
      {/* Apply to Job Modal */}
      <ApplyToJobModal
        isOpen={applyModalOpen}
        onClose={() => setApplyModalOpen(false)}
        candidate={
          candidate
            ? {
                id: candidate.id,
                name: candidateName,
                email: candidate.email,
                phone: candidate.phone || undefined,
                resumeUrl: candidate.resumeUrl,
                resumeFileName: candidate.resumeFileName,
              }
            : null
        }
        existingApplications={candidateApps}
      />

      {/* Delete Candidate Confirmation Modal */}
      <DeleteCandidateModal
        isOpen={Boolean(candidate) && isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={onConfirmDeleteCandidate}
        candidateName={candidateName}
        isDeleting={isDeletingCandidate}
      />

      {/* Delete Document Confirmation Modal */}
      <DeleteDocumentModal
        isOpen={!!docToDelete}
        onClose={() => setDocToDelete(null)}
        onConfirm={onConfirmDeleteDoc}
        documentName={docToDelete?.name}
        isLoading={isDeletingDoc}
      />
    </>
  );
}
