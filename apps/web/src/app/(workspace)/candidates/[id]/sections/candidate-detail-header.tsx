import Link from "next/link";
import { ArrowLeft, Mail, Phone, Pencil, Trash2 } from "lucide-react";
import { CandidateProfileMetaGrid } from "@/components/candidates/shared/candidate-profile-meta-grid";
import { AppButton, MobileOverflowMenu } from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";
import { getGenderLabel, normalizeEmailAddress } from "@/lib/utils";

interface CandidateDetailHeaderProps {
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone?: string;
  firstName?: string | null;
  lastName?: string | null;
  gender?: string | null;
  dob?: string | null;
  candidateCreated: string;
  candidateUpdated: string;
  canEdit: boolean;
  isDeleting: boolean;
  onOpenDeleteModal: () => void;
}

export function CandidateDetailHeader({
  candidateId,
  candidateName,
  candidateEmail,
  candidatePhone,
  firstName,
  lastName,
  gender,
  dob,
  candidateCreated,
  candidateUpdated,
  canEdit: _canEdit,
  isDeleting,
  onOpenDeleteModal,
}: CandidateDetailHeaderProps) {
  const { t } = useI18n();

  const canUpdateCandidate = useHasPermission("candidate:update");
  const canDeleteCandidate = useHasPermission("candidate:delete");
  const editHref = `/candidates/${candidateId}/edit`;
  const normalizedEmail = normalizeEmailAddress(candidateEmail);

  return (
    <div className="space-y-4">
      {/* Back Link */}
      <div>
        <Link
          href="/candidates"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {t("common.back")}: {t("candidates.title")}
          </span>
        </Link>
      </div>

      {/* Unified Candidate Identity & Overview Card */}
      <div className="rounded-xl border border-border bg-card text-card-foreground p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-row items-start sm:items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="text-lg sm:text-2xl font-bold text-foreground break-words">
              {candidateName}
            </h1>
            <div className="flex items-center gap-x-3 gap-y-1 text-xs text-muted-foreground flex-wrap">
              {normalizedEmail && (
                <a
                  href={`mailto:${normalizedEmail}`}
                  className="flex items-center gap-1 hover:text-primary transition-colors min-w-0 break-all"
                >
                  <Mail
                    className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                  <span>{normalizedEmail}</span>
                </a>
              )}
              {candidatePhone && (
                <a
                  href={`tel:${candidatePhone}`}
                  className="flex items-center gap-1 hover:text-primary transition-colors"
                >
                  <Phone
                    className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">{candidatePhone}</span>
                </a>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          {(canUpdateCandidate || canDeleteCandidate) && (
            <div className="flex items-center justify-end gap-2 shrink-0">
              <div className="hidden sm:flex items-center gap-2">
                {canUpdateCandidate && (
                  <AppButton href={editHref} variant="outline" icon={Pencil}>
                    {t("common.edit")}
                  </AppButton>
                )}
                {canDeleteCandidate && (
                  <AppButton
                    type="button"
                    variant="outline"
                    icon={Trash2}
                    pending={isDeleting}
                    onClick={onOpenDeleteModal}
                    className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    {t("common.delete")}
                  </AppButton>
                )}
              </div>
              <MobileOverflowMenu
                size="sm"
                ariaLabel={`${t("common.actions")}: ${candidateName}`}
                actions={[
                  ...(canUpdateCandidate
                    ? [
                        {
                          id: "edit",
                          label: t("common.edit"),
                          icon: Pencil,
                          href: editHref,
                        },
                      ]
                    : []),
                  ...(canDeleteCandidate
                    ? [
                        {
                          id: "delete",
                          label: t("common.delete"),
                          icon: Trash2,
                          destructive: true,
                          disabled: isDeleting,
                          onSelect: onOpenDeleteModal,
                        },
                      ]
                    : []),
                ]}
              />
            </div>
          )}
        </div>

        <CandidateProfileMetaGrid
          firstName={firstName}
          lastName={lastName}
          genderLabel={getGenderLabel(gender, t)}
          dob={dob}
          createdAtLabel={candidateCreated}
          updatedAtLabel={candidateUpdated}
        />
      </div>
    </div>
  );
}
