"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  Building2,
  Calendar,
  FileText,
  Globe,
  History,
  LayoutDashboard,
  Mail,
  Plug,
  Radio,
  Settings,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
} from "lucide-react";

import {
  NavMain,
  type NavMainItem,
  type NavMainSubItem,
} from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import { TeamSwitcher } from "@/components/team-switcher";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";
import {
  useHasAnyPermission,
  useHasPermission,
} from "@/hooks/use-has-permission";
import { useOrgNavCounts } from "@/hooks/use-queries";
import { useI18n } from "@/i18n";

function isPathMatch(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();
  const { t } = useI18n();

  const canViewJobs = useHasPermission("job:view");
  const canViewCandidates = useHasPermission("candidate:view");
  const canViewApplications = useHasAnyPermission([
    "application:view",
    "application:view_assigned",
  ]);
  const canViewInterviews = useHasAnyPermission([
    "interview:view",
    "interview:view_own",
  ]);
  const canViewSourcing = useHasPermission("sourcing:view");

  const { data: navCounts } = useOrgNavCounts({
    enabled:
      canViewJobs ||
      canViewCandidates ||
      canViewApplications ||
      canViewInterviews ||
      canViewSourcing,
  });

  const canViewGeneral = useHasPermission("org:view");
  const canViewEmailTemplates = useHasPermission("email:view");
  const canManageMembers = useHasPermission("org:manage_members");
  const canManageRoles = useHasPermission("org:manage_roles");
  const canViewAuditLog = useHasPermission("org:view_audit_log");
  const canManageIntegrations = useHasPermission(
    "settings:manage_integrations",
  );
  const canDeleteJobs = useHasPermission("job:delete");
  const canDeleteCandidates = useHasPermission("candidate:delete");
  const canDeleteApplications = useHasPermission("application:delete");
  const canDeleteInterviews = useHasPermission("interview:delete");
  const canDeleteSourcing = useHasPermission("sourcing:delete");
  const canAccessTrash =
    canDeleteJobs ||
    canDeleteCandidates ||
    canDeleteApplications ||
    canDeleteInterviews ||
    canDeleteSourcing;

  const settingsItems: NavMainSubItem[] = [
    ...(canViewGeneral
      ? [
          {
            id: "general",
            title: t("settings.tabs.general"),
            url: "/settings",
            icon: Building2,
            isActive: pathname === "/settings",
          },
          {
            id: "localization",
            title: t("settings.tabs.localization"),
            url: "/settings/localization",
            icon: Globe,
            isActive: isPathMatch(pathname, "/settings/localization"),
          },
        ]
      : []),
    ...(canViewEmailTemplates
      ? [
          {
            id: "email",
            title: t("settings.tabs.email"),
            url: "/settings/email",
            icon: Mail,
            isActive: isPathMatch(pathname, "/settings/email"),
          },
        ]
      : []),
    ...(canManageMembers
      ? [
          {
            id: "members",
            title: t("settings.tabs.members"),
            url: "/settings/members",
            icon: UserCog,
            isActive: isPathMatch(pathname, "/settings/members"),
          },
        ]
      : []),
    ...(canManageRoles
      ? [
          {
            id: "roles",
            title: t("settings.tabs.roles"),
            url: "/settings/roles",
            icon: ShieldCheck,
            isActive: isPathMatch(pathname, "/settings/roles"),
          },
        ]
      : []),
    ...(canViewAuditLog
      ? [
          {
            id: "audit-log",
            title: t("settings.tabs.auditLog"),
            url: "/settings/audit-log",
            icon: History,
            isActive: isPathMatch(pathname, "/settings/audit-log"),
          },
        ]
      : []),
    ...(canManageIntegrations
      ? [
          {
            id: "integrations",
            title: t("settings.tabs.integrations"),
            url: "/settings/integrations",
            icon: Plug,
            isActive: isPathMatch(pathname, "/settings/integrations"),
          },
        ]
      : []),
    ...(canAccessTrash
      ? [
          {
            id: "trash",
            title: t("settings.tabs.trash"),
            url: "/settings/trash",
            icon: Trash2,
            isActive: isPathMatch(pathname, "/settings/trash"),
          },
        ]
      : []),
  ];

  const navItems: NavMainItem[] = [
    {
      id: "dashboard",
      title: t("nav.dashboard"),
      url: "/dashboard",
      icon: LayoutDashboard,
      isActive: pathname === "/dashboard",
    },
    ...(canViewJobs
      ? [
          {
            id: "jobs",
            title: t("nav.jobs"),
            url: "/jobs",
            icon: Briefcase,
            isActive: isPathMatch(pathname, "/jobs"),
            count: navCounts?.jobs,
          },
        ]
      : []),
    ...(canViewCandidates
      ? [
          {
            id: "candidates",
            title: t("nav.candidates"),
            url: "/candidates",
            icon: Users,
            isActive: isPathMatch(pathname, "/candidates"),
            count: navCounts?.candidates,
          },
        ]
      : []),
    ...(canViewApplications
      ? [
          {
            id: "applications",
            title: t("nav.applications"),
            url: "/applications",
            icon: FileText,
            isActive: isPathMatch(pathname, "/applications"),
            count: navCounts?.applications,
          },
        ]
      : []),
    ...(canViewInterviews
      ? [
          {
            id: "interviews",
            title: t("nav.interviews"),
            url: "/interviews",
            icon: Calendar,
            isActive: isPathMatch(pathname, "/interviews"),
            count: navCounts?.interviews,
          },
        ]
      : []),
    ...(canViewSourcing
      ? [
          {
            id: "sourcing",
            title: t("nav.features.sourceTracking"),
            url: "/source-tracking",
            icon: Radio,
            isActive: isPathMatch(pathname, "/source-tracking"),
            count: navCounts?.sourcing,
          },
        ]
      : []),
    ...(settingsItems.length > 0
      ? [
          {
            id: "settings",
            title: t("nav.settings"),
            url: settingsItems[0].url,
            icon: Settings,
            isActive: isPathMatch(pathname, "/settings"),
            items: settingsItems,
          },
        ]
      : []),
  ];

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <TeamSwitcher />
      </SidebarHeader>
      <SidebarContent>
        <NavMain label={t("nav.navigationGroup")} items={navItems} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
