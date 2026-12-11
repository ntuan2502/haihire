"use client";

import { useState, useMemo } from "react";
import { useInviteLinks } from "@/hooks/use-queries";
import { useClientHost } from "@/hooks/use-client-host";
import { useI18n } from "@/i18n";
import { toast } from "@/lib/toast";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  InviteLinksCard,
  InviteUsageDrawer,
  RevokeLinkModal,
} from "@/components/settings/members";
import { partitionOrgInvites } from "@/components/settings/members/invite-format";
import { useMembersAccess } from "@/components/settings/members/use-members-access";
import { useMembersInviteActions } from "@/components/settings/members/use-members-invites";
import { AppButton, LoadingSpinner, StatusState } from "@/components/shared";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function MemberInviteLinksPage() {
  const { t } = useI18n();
  const { canManageMembers, permLoading, inviteRoleOptions, getRoleLabel } =
    useMembersAccess();

  const {
    data: serverInviteLinks = [],
    isLoading: linksLoading,
    isError: linksError,
    error: linksErrorObj,
    refetch: refetchLinks,
  } = useInviteLinks({ enabled: canManageMembers, includeRevoked: true });

  const {
    mountedTime,
    linkToRevoke,
    isRevokeModalOpen,
    revokingId,
    openRevokeModal,
    closeRevokeModal,
    handleConfirmRevokeLink,
  } = useMembersInviteActions(refetchLinks);

  const [usageDrawerLinkId, setUsageDrawerLinkId] = useState<string | null>(
    null,
  );
  const displayHost = useClientHost("localhost:3000");

  const { shareableLinks } = useMemo(
    () => partitionOrgInvites(serverInviteLinks),
    [serverInviteLinks],
  );

  const usageDrawerLink = useMemo(
    () =>
      usageDrawerLinkId
        ? (shareableLinks.find((l) => l.id === usageDrawerLinkId) ?? null)
        : null,
    [shareableLinks, usageDrawerLinkId],
  );

  if (permLoading) {
    return <LoadingSpinner />;
  }

  if (!canManageMembers) {
    return (
      <StatusState
        status="403"
        variant="card"
        actionLabel={t("common.dashboard")}
        actionHref="/dashboard"
      />
    );
  }

  if (linksError) {
    return (
      <div
        role="alert"
        className="p-6 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-center space-y-3"
      >
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-destructive/15 mx-auto">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="font-semibold text-sm">
            {t("members.invitesLoadError")}
          </p>
          <p className="text-xs text-destructive/80 mt-1">
            {getApiErrorMessage(linksErrorObj, t)}
          </p>
        </div>
        <div>
          <AppButton
            type="button"
            variant="outline"
            icon={RefreshCw}
            onClick={() => {
              void refetchLinks?.();
            }}
          >
            {t("common.retry")}
          </AppButton>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-4 animate-in fade-in duration-200">
      <InviteLinksCard
        canEdit={canManageMembers}
        roleOptions={inviteRoleOptions}
        getRoleLabel={getRoleLabel}
        serverInviteLinks={shareableLinks}
        isLoading={Boolean(linksLoading)}
        refetchLinks={refetchLinks}
        onRevokeClick={openRevokeModal}
        onViewUsagesClick={(link) => setUsageDrawerLinkId(link.id)}
        revokingId={revokingId}
        onError={(msg) => toast.error(msg)}
        displayHost={displayHost}
        mountedTime={mountedTime}
      />

      <InviteUsageDrawer
        link={usageDrawerLink}
        isOpen={Boolean(usageDrawerLink)}
        onClose={() => setUsageDrawerLinkId(null)}
        getRoleLabel={getRoleLabel}
      />

      <RevokeLinkModal
        isOpen={isRevokeModalOpen}
        linkId={linkToRevoke}
        onClose={closeRevokeModal}
        onConfirm={handleConfirmRevokeLink}
        isLoading={!!revokingId}
      />
    </div>
  );
}
