import { Mail, Phone, Pencil, Trash2 } from "lucide-react";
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
    <div className="rounded-xl border border-border bg-card text-card-foreground p-5 sm:p-6 shadow-xs space-y-4 @container">
      {/* Unified Candidate Identity & Overview Card */}
      <div className="flex flex-col @lg:flex-row @lg:items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-foreground break-words flex-1 min-w-0">
              {candidateName}
            </h1>
            {(canUpdateCandidate || canDeleteCandidate) && (
              <div className="sm:hidden shrink-0">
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
          <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            {normalizedEmail && (
              <a
                href={`mailto:${normalizedEmail}`}
                className="flex items-center gap-1.5 hover:text-primary transition-colors min-w-0 break-all"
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
                className="flex items-center gap-1.5 hover:text-primary transition-colors"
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
          <div className="hidden sm:flex flex-wrap items-center gap-2 shrink-0">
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
  );
}
