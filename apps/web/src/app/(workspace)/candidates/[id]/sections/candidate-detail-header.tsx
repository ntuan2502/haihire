import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Mail, Phone, Pencil, Trash2 } from "lucide-react";
import { AppButton, MobileOverflowMenu } from "@/components/shared";
import { useHasPermission } from "@/hooks/use-has-permission";
import { useI18n } from "@/i18n";

interface CandidateDetailHeaderProps {
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone?: string;
  canEdit: boolean;
  isDeleting: boolean;
  onOpenDeleteModal: () => void;
}

export function CandidateDetailHeader({
  candidateId,
  candidateName,
  candidateEmail,
  candidatePhone,
  canEdit: _canEdit,
  isDeleting,
  onOpenDeleteModal,
}: CandidateDetailHeaderProps) {
  const router = useRouter();
  const { t } = useI18n();

  const canUpdateCandidate = useHasPermission("candidate:update");
  const canDeleteCandidate = useHasPermission("candidate:delete");

  return (
    <div className="space-y-4">
      {/* Back Link */}
      <div>
        <Link
          href="/candidates"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>
            {t("common.back")}: {t("candidates.title")}
          </span>
        </Link>
      </div>

      {/* Candidate Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground break-words">
            {candidateName}
          </h1>
          <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1 flex-wrap">
            <a
              href={`mailto:${candidateEmail}`}
              className="flex items-center gap-1 hover:text-foreground transition-colors min-w-0 break-all"
            >
              <Mail className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span>{candidateEmail}</span>
            </a>
            {candidatePhone && (
              <a
                href={`tel:${candidatePhone}`}
                className="flex items-center gap-1 hover:text-foreground transition-colors"
              >
                <Phone className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span>{candidatePhone}</span>
              </a>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        {(canUpdateCandidate || canDeleteCandidate) && (
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-2">
              {canUpdateCandidate && (
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={Pencil}
                  onClick={() => router.push(`/candidates/${candidateId}/edit`)}
                  className="shadow-xs"
                >
                  {t("common.edit")}
                </AppButton>
              )}
              {canDeleteCandidate && (
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={Trash2}
                  pending={isDeleting}
                  onClick={onOpenDeleteModal}
                  className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive shadow-xs"
                >
                  {t("common.delete")}
                </AppButton>
              )}
            </div>
            <MobileOverflowMenu
              size="sm"
              actions={[
                ...(canUpdateCandidate
                  ? [
                      {
                        id: "edit",
                        label: t("common.edit"),
                        icon: Pencil,
                        onSelect: () =>
                          router.push(`/candidates/${candidateId}/edit`),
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
    </div>
  );
}
