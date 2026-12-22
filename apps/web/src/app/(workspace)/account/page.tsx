"use client";

import { useCallback, useContext, useMemo, useState } from "react";
import { useQueryClient, QueryClientContext } from "@tanstack/react-query";
import { normalizeOrgLocalization } from "@haihire/shared";
import { AccountCurrentOrgCard } from "@/components/settings/account/account-current-org-card";
import { AccountDataPrivacyCard } from "@/components/settings/account/account-data-privacy-card";
import { AccountPreferencesCard } from "@/components/settings/account/account-preferences-card";
import { AccountProfileCard } from "@/components/settings/account/account-profile-card";
import { DeletedOrganizationsCard } from "@/components/settings/account/deleted-organizations-card";
import { LeaveOrganizationModal } from "@/components/settings/leave-organization-modal";
import { useAuth } from "@/context/auth-context";
import { queryKeys } from "@/hooks/use-queries";
import type { User } from "@/types";

export default function AccountPage() {
  const { user, isOwner, updateUser } = useAuth();
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const queryClient = useContext(QueryClientContext) ?? null;
  void useQueryClient;

  const orgLocalization = useMemo(
    () => normalizeOrgLocalization(user?.organization),
    [user?.organization],
  );

  const syncUpdatedUser = useCallback(
    (updatedUser: User) => {
      updateUser?.(updatedUser);
      queryClient?.invalidateQueries({ queryKey: queryKeys.orgMembers() });
      queryClient?.invalidateQueries({
        queryKey: queryKeys.orgInterviewers(),
      });
      queryClient?.invalidateQueries({ queryKey: queryKeys.inviteLinks() });
      queryClient?.invalidateQueries({
        queryKey: ["organization", "audit-logs"],
      });
    },
    [queryClient, updateUser],
  );

  return (
    <>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-6 min-w-0">
          <AccountProfileCard
            user={user}
            orgLocalization={orgLocalization}
            onUserUpdated={syncUpdatedUser}
          />
        </div>

        <div className="xl:col-span-5 space-y-6 min-w-0">
          <AccountPreferencesCard
            user={user}
            orgLocalization={orgLocalization}
            onUserUpdated={(updatedUser) => updateUser?.(updatedUser)}
          />

          {user?.organization && (
            <AccountCurrentOrgCard
              organization={user.organization}
              role={user.role}
              isOwner={isOwner}
              onLeaveClick={() => setLeaveModalOpen(true)}
            />
          )}

          <DeletedOrganizationsCard />

          <AccountDataPrivacyCard />
        </div>
      </div>

      <LeaveOrganizationModal
        isOpen={leaveModalOpen}
        organizationName={user?.organization?.name}
        onClose={() => setLeaveModalOpen(false)}
      />
    </>
  );
}
