"use client";

import { useState, useMemo } from "react";
import {
  useOrgMembers,
  useUpdateMemberRoleMutation,
  useRemoveMemberMutation,
  useTransferOwnershipMutation,
} from "@/hooks/use-queries";
import { type Role } from "@haihire/shared";
import { useI18n } from "@/i18n";
import { useLocalization } from "@/components/providers";
import { toast } from "@/lib/toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { getUserDisplayName } from "@/lib/utils";
import {
  MembersListCard,
  RemoveMemberModal,
  TransferOwnershipModal,
  type MemberModalTarget,
} from "@/components/settings/members";
import { useMembersAccess } from "@/components/settings/members/use-members-access";
import {
  AppButton,
  ConfirmDestructiveModal,
  LoadingSpinner,
  StatusState,
} from "@/components/shared";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function MembersSettingsPage() {
  const { t } = useI18n();
  const { localization } = useLocalization();
  const {
    user,
    isOwner,
    refreshUser,
    canManageMembers,
    canManageAdminTargets,
    roleOptions,
    inviteRoleOptions,
    getRoleLabel,
  } = useMembersAccess();

  const {
    data: members = [],
    isLoading: membersLoading,
    isError: membersError,
    error: membersErrorObj,
    refetch: refetchMembers,
  } = useOrgMembers({
    enabled: canManageMembers,
  });
  const updateMemberRoleMutation = useUpdateMemberRoleMutation();
  const removeMemberMutation = useRemoveMemberMutation();
  const transferOwnershipMutation = useTransferOwnershipMutation();

  const [memberToTransfer, setMemberToTransfer] =
    useState<MemberModalTarget | null>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] =
    useState<MemberModalTarget | null>(null);
  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false);
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    memberId: string;
    memberName: string;
    oldRole: Role;
    newRole: Role;
  } | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const executeRoleChange = async (memberId: string, newRole: Role) => {
    try {
      setActionLoadingId(memberId);
      await updateMemberRoleMutation.mutateAsync({ memberId, role: newRole });
      toast.success(t("members.updateRoleSuccess"));
      setPendingRoleChange(null);
      refetchMembers?.();
    } catch (err) {
      console.error(err);
      toast.error(getApiErrorMessage(err, t) || t("members.updateRoleError"));
      refetchMembers?.();
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmTransferOwnership = async () => {
    if (!memberToTransfer) return;
    try {
      setActionLoadingId(memberToTransfer.id);
      await transferOwnershipMutation.mutateAsync(memberToTransfer.id);
      await refreshUser?.();
      refetchMembers?.();
      toast.success(t("members.transferOwnershipSuccess"));
      setIsTransferModalOpen(false);
    } catch (err) {
      console.error(err);
      toast.error(getApiErrorMessage(err, t));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!memberToRemove) return;
    try {
      setActionLoadingId(memberToRemove.id);
      await removeMemberMutation.mutateAsync(memberToRemove.id);
      toast.success(t("members.removeMemberSuccess"));
      setIsRemoveModalOpen(false);
    } catch (err) {
      console.error(err);
      toast.error(getApiErrorMessage(err, t));
      refetchMembers?.();
    } finally {
      setActionLoadingId(null);
    }
  };

  const combinedMembers = useMemo(() => {
    if (members && members.length > 0) {
      return members
        .map((m) => ({
          id: m.id,
          name: getUserDisplayName(m, localization),
          firstName: m.firstName ?? null,
          lastName: m.lastName ?? null,
          email: m.email,
          role: m.role || "MEMBER",
          avatarUrl: m.avatarUrl,
          createdAt: m.createdAt,
          isOwner: Boolean(
            (m as { isOwner?: boolean }).isOwner ||
            (user?.organization?.ownerId && user.organization.ownerId === m.id),
          ),
          isCurrent: m.id === user?.id || m.email === user?.email,
        }))
        .sort((a, b) => {
          if (a.isOwner && !b.isOwner) return -1;
          if (!a.isOwner && b.isOwner) return 1;
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          if (timeA !== timeB) return timeA - timeB;
          return a.id.localeCompare(b.id);
        });
    }

    if (user) {
      return [
        {
          id: user.id,
          name: getUserDisplayName(user, localization),
          firstName: user.firstName ?? null,
          lastName: user.lastName ?? null,
          email: user.email,
          role: user.role,
          avatarUrl: user.avatarUrl,
          isOwner: Boolean(
            user.isOwner ||
            (user.organization?.ownerId &&
              user.organization.ownerId === user.id),
          ),
          isCurrent: true,
        },
      ];
    }

    return [];
  }, [members, user, localization]);

  const handleRoleChange = (memberId: string, newRole: Role) => {
    const target = combinedMembers.find((m) => m.id === memberId);
    if (!target || target.role === newRole) return;
    setPendingRoleChange({
      memberId,
      memberName: target.name,
      oldRole: target.role,
      newRole,
    });
  };

  if (!canManageMembers) {
    return (
      <StatusState
        status="403"
        variant="card"
        actionLabel={t("settings.backToSettings")}
        actionHref="/settings"
      />
    );
  }

  if (membersLoading && members.length === 0) {
    return <LoadingSpinner />;
  }

  if (membersError) {
    return (
      <div
        role="alert"
        className="p-6 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-center space-y-3"
      >
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-destructive/15 mx-auto">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="font-semibold text-sm">{t("members.loadError")}</p>
          <p className="text-xs text-destructive/80 mt-1">
            {getApiErrorMessage(membersErrorObj, t)}
          </p>
        </div>
        <div>
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            icon={RefreshCw}
            onClick={() => {
              void refetchMembers?.();
            }}
          >
            {t("common.retry")}
          </AppButton>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6 animate-in fade-in duration-200">
      <MembersListCard
        members={combinedMembers}
        isLoading={Boolean(membersLoading)}
        canManageMembers={canManageMembers}
        canEdit={canManageMembers}
        isOwner={isOwner}
        canManageAdminTargets={canManageAdminTargets}
        currentUserId={user?.id}
        actionLoadingId={actionLoadingId}
        roleOptions={inviteRoleOptions}
        filterRoleOptions={roleOptions}
        getRoleLabel={getRoleLabel}
        onRoleChange={handleRoleChange}
        onTransferOwnershipClick={(m) => {
          setMemberToTransfer(m);
          setIsTransferModalOpen(true);
        }}
        onRemoveMemberClick={(m) => {
          setMemberToRemove(m);
          setIsRemoveModalOpen(true);
        }}
      />

      <RemoveMemberModal
        isOpen={isRemoveModalOpen}
        member={memberToRemove}
        onClose={() => setIsRemoveModalOpen(false)}
        onConfirm={handleConfirmRemoveMember}
        isLoading={actionLoadingId === memberToRemove?.id}
      />

      <TransferOwnershipModal
        isOpen={isTransferModalOpen}
        member={memberToTransfer}
        onClose={() => setIsTransferModalOpen(false)}
        onConfirm={handleConfirmTransferOwnership}
        isLoading={actionLoadingId === memberToTransfer?.id}
      />

      <ConfirmDestructiveModal
        isOpen={Boolean(pendingRoleChange)}
        onClose={() => setPendingRoleChange(null)}
        onConfirm={() =>
          pendingRoleChange
            ? executeRoleChange(
                pendingRoleChange.memberId,
                pendingRoleChange.newRole,
              )
            : undefined
        }
        title={t("members.changeRoleConfirmTitle")}
        description={
          pendingRoleChange
            ? t("members.changeRoleConfirmDesc", {
                name: pendingRoleChange.memberName,
                oldRole: getRoleLabel(pendingRoleChange.oldRole),
                newRole: getRoleLabel(pendingRoleChange.newRole),
              })
            : ""
        }
        confirmButtonLabel={t("members.changeRoleConfirmAction")}
        cancelButtonLabel={t("common.cancel")}
        isLoading={
          Boolean(pendingRoleChange) &&
          actionLoadingId === pendingRoleChange?.memberId
        }
        variant="warning"
      />
    </div>
  );
}
