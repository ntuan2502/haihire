"use client";

import { useContext, useState } from "react";
import { useRouter } from "next/navigation";
import { QueryClientContext } from "@tanstack/react-query";
import { AlertTriangle, LogOut, Trash2 } from "lucide-react";
import { SOFT_DELETE_RECOVERY_DAYS } from "@haihire/shared";
import { useAuth } from "@/context/auth-context";
import { useDeleteMyOrgMutation } from "@/hooks/use-queries";
import { LeaveOrganizationModal } from "@/components/settings/leave-organization-modal";
import { AppButton, ConfirmDestructiveModal } from "@/components/shared";
import { useI18n } from "@/i18n";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";

interface OrgDangerZoneCardProps {
  isOwner: boolean;
  organizationName?: string | null;
  persistedOrgSlug: string;
}

export function OrgDangerZoneCard({
  isOwner,
  organizationName,
  persistedOrgSlug,
}: OrgDangerZoneCardProps) {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const { t } = useI18n();
  const deleteOrgMutation = useDeleteMyOrgMutation();
  const queryClient = useContext(QueryClientContext) ?? null;

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [isFinalizingDelete, setIsFinalizingDelete] = useState(false);

  const handleDeleteOrg = async () => {
    setIsFinalizingDelete(true);
    try {
      await deleteOrgMutation.mutateAsync();
      queryClient?.clear();
      await refreshUser();
      toast.success(
        t("settings.deleteOrgSuccess", { days: SOFT_DELETE_RECOVERY_DAYS }),
      );
      setDeleteModalOpen(false);
      router.replace("/auth/onboarding");
    } catch (err) {
      console.error("Failed to delete organization:", err);
      toast.error(getApiErrorMessage(err, t));
    } finally {
      setIsFinalizingDelete(false);
    }
  };

  return (
    <>
      <div className="@container min-w-0 rounded-xl border border-destructive/30 bg-card text-card-foreground p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-destructive/10 border border-destructive/20 text-destructive shrink-0">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-destructive">
              {t("settings.dangerZone")}
            </h2>
            <p className="text-xs text-destructive/80 mt-0.5">
              {t("settings.dangerZoneDesc", {
                days: SOFT_DELETE_RECOVERY_DAYS,
              })}
            </p>
          </div>
        </div>

        {isOwner ? (
          <>
            <div className="border-t border-destructive/20 pt-4 flex flex-col @sm:flex-row @sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-xs font-semibold text-foreground">
                  {t("settings.deleteOrg")}
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {t("settings.deleteOrgDesc", {
                    days: SOFT_DELETE_RECOVERY_DAYS,
                  })}
                </p>
              </div>

              <AppButton
                type="button"
                variant="destructive"
                icon={Trash2}
                onClick={() => setDeleteModalOpen(true)}
                className="shrink-0 self-start @sm:self-auto"
              >
                {t("common.delete")}
              </AppButton>
            </div>

            <div className="border-t border-destructive/15 pt-3 flex flex-col @sm:flex-row @sm:items-center justify-between gap-3">
              <p className="text-[11px] text-muted-foreground min-w-0">
                {t("settings.ownerLeaveHint")}
              </p>
              <AppButton
                href="/settings/members"
                variant="outline"
                className="shrink-0 self-start @sm:self-auto"
              >
                {t("settings.goToMembersTransfer")}
              </AppButton>
            </div>
          </>
        ) : (
          <div className="border-t border-destructive/20 pt-4 flex flex-col @sm:flex-row @sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-foreground">
                {t("settings.leaveOrg")}
              </h3>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {t("settings.leaveOrgDesc")}
              </p>
            </div>

            <AppButton
              type="button"
              variant="destructive"
              icon={LogOut}
              onClick={() => setLeaveModalOpen(true)}
              className="shrink-0 self-start @sm:self-auto"
            >
              {t("settings.leaveOrgButton")}
            </AppButton>
          </div>
        )}
      </div>

      <ConfirmDestructiveModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleDeleteOrg}
        title={t("settings.deleteOrg")}
        description={t("settings.dangerZoneDesc", {
          days: SOFT_DELETE_RECOVERY_DAYS,
        })}
        notice={t("settings.deleteOrgConfirmPrompt", {
          slug: persistedOrgSlug,
          days: SOFT_DELETE_RECOVERY_DAYS,
        })}
        confirmMatchText={persistedOrgSlug}
        confirmButtonLabel={t("settings.deleteOrgButton")}
        cancelButtonLabel={t("common.cancel")}
        isLoading={deleteOrgMutation.isPending || isFinalizingDelete}
        variant="danger"
      />

      <LeaveOrganizationModal
        isOpen={leaveModalOpen}
        organizationName={organizationName}
        onClose={() => setLeaveModalOpen(false)}
      />
    </>
  );
}
