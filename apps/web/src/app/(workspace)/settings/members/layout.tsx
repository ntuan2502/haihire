"use client";

import type { ReactNode } from "react";
import { useMemo } from "react";
import { usePathname } from "next/navigation";
import { Users, Mail, Link2 } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/i18n";
import { usePermissionState } from "@/hooks/use-has-permission";
import { useOrgMembers, useInviteLinks } from "@/hooks/use-queries";
import { LoadingSpinner, PageHeader, StatusState } from "@/components/shared";
import {
  SettingsSubTabs,
  type SettingsSubTabLinkItem,
} from "@/components/settings/settings-sub-tabs";
import { partitionOrgInvites } from "@/components/settings/members/invite-format";

export default function MembersSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const { user } = useAuth();
  const canManageMembersState = usePermissionState("org:manage_members");
  const canManageMembers = canManageMembersState.allowed;
  const permLoading = canManageMembersState.isLoading;

  const {
    data: members = [],
    isLoading: membersLoading,
    isError: membersError,
  } = useOrgMembers({
    enabled: canManageMembers,
  });
  const {
    data: serverInviteLinks = [],
    isLoading: linksLoading,
    isError: linksError,
  } = useInviteLinks({
    enabled: canManageMembers,
    includeRevoked: true,
  });

  const { activeEmailInvites, shareableLinks } = useMemo(
    () => partitionOrgInvites(serverInviteLinks),
    [serverInviteLinks],
  );

  const membersCount =
    !membersLoading && !membersError
      ? members.length > 0
        ? members.length
        : user
          ? 1
          : 0
      : undefined;
  const activeEmailInviteCount =
    !linksLoading && !linksError ? activeEmailInvites.length : undefined;
  const shareableLinksCount =
    !linksLoading && !linksError ? shareableLinks.length : undefined;

  const tabs: SettingsSubTabLinkItem[] = [
    {
      href: "/settings/members",
      label: t("members.tabMembers"),
      icon: Users,
      count: membersCount,
      isActive: pathname === "/settings/members",
    },
    {
      href: "/settings/members/invitations",
      label: t("members.tabEmailInvites"),
      icon: Mail,
      count: activeEmailInviteCount,
      isActive: pathname.startsWith("/settings/members/invitations"),
    },
    {
      href: "/settings/members/links",
      label: t("members.tabShareableLinks"),
      icon: Link2,
      count: shareableLinksCount,
      isActive: pathname.startsWith("/settings/members/links"),
    },
  ];

  return (
    <div className="flex flex-1 flex-col w-full space-y-4 animate-in fade-in duration-200 min-w-0">
      <PageHeader title={t("members.title")} />

      {permLoading ? (
        <LoadingSpinner />
      ) : !canManageMembers ? (
        <StatusState
          status="403"
          variant="card"
          actionLabel={t("common.dashboard")}
          actionHref="/dashboard"
        />
      ) : (
        <>
          <SettingsSubTabs ariaLabel={t("members.title")} items={tabs} />
          {children}
        </>
      )}
    </div>
  );
}
