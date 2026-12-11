import { Role, type Permission } from "@haihire/shared";

export const ROLES: Array<{
  role: Role;
  labelKey:
    | "roleAdmin"
    | "roleRecruiter"
    | "roleHiringManager"
    | "roleInterviewer"
    | "roleMember";
}> = [
  { role: Role.ADMIN, labelKey: "roleAdmin" },
  { role: Role.RECRUITER, labelKey: "roleRecruiter" },
  { role: Role.HIRING_MANAGER, labelKey: "roleHiringManager" },
  { role: Role.INTERVIEWER, labelKey: "roleInterviewer" },
  { role: Role.MEMBER, labelKey: "roleMember" },
];

export interface PermissionCategory {
  categoryKey:
    | "categoryOrg"
    | "categoryJob"
    | "categoryCandidate"
    | "categoryApplication"
    | "categoryInterview"
    | "categorySourcing"
    | "categoryEmail"
    | "categorySettings";
  permissions: Permission[];
}

export interface PermissionDependencyRule {
  requiresAny: readonly Permission[];
  autoEnable: Permission;
}

export const PERMISSION_DEPENDENCY_RULES: Partial<
  Record<Permission, PermissionDependencyRule>
> = {
  "org:update": { requiresAny: ["org:view"], autoEnable: "org:view" },
  "job:create": { requiresAny: ["job:view"], autoEnable: "job:view" },
  "job:update": { requiresAny: ["job:view"], autoEnable: "job:view" },
  "job:delete": { requiresAny: ["job:view"], autoEnable: "job:view" },
  "candidate:create": {
    requiresAny: ["candidate:view"],
    autoEnable: "candidate:view",
  },
  "candidate:update": {
    requiresAny: ["candidate:view"],
    autoEnable: "candidate:view",
  },
  "candidate:delete": {
    requiresAny: ["candidate:view"],
    autoEnable: "candidate:view",
  },
  "candidate:document_upload": {
    requiresAny: ["candidate:view"],
    autoEnable: "candidate:view",
  },
  "candidate:document_download": {
    requiresAny: ["candidate:view"],
    autoEnable: "candidate:view",
  },
  "candidate:document_delete": {
    requiresAny: ["candidate:view"],
    autoEnable: "candidate:view",
  },
  "application:create": {
    requiresAny: ["application:view", "application:view_assigned"],
    autoEnable: "application:view",
  },
  "application:update": {
    requiresAny: ["application:view", "application:view_assigned"],
    autoEnable: "application:view",
  },
  "application:update_stage": {
    requiresAny: ["application:view", "application:view_assigned"],
    autoEnable: "application:view",
  },
  "application:delete": {
    requiresAny: ["application:view", "application:view_assigned"],
    autoEnable: "application:view",
  },
  "application:document_download": {
    requiresAny: ["application:view", "application:view_assigned"],
    autoEnable: "application:view_assigned",
  },
  "application:document_delete": {
    requiresAny: ["application:view", "application:view_assigned"],
    autoEnable: "application:view",
  },
  "interview:create": {
    requiresAny: ["interview:view", "interview:view_own"],
    autoEnable: "interview:view",
  },
  "interview:update": {
    requiresAny: ["interview:view", "interview:view_own"],
    autoEnable: "interview:view",
  },
  "interview:delete": {
    requiresAny: ["interview:view", "interview:view_own"],
    autoEnable: "interview:view",
  },
  "interview:scorecard_submit": {
    requiresAny: ["interview:view", "interview:view_own"],
    autoEnable: "interview:view_own",
  },
  "sourcing:create": {
    requiresAny: ["sourcing:view"],
    autoEnable: "sourcing:view",
  },
  "sourcing:update": {
    requiresAny: ["sourcing:view"],
    autoEnable: "sourcing:view",
  },
  "sourcing:delete": {
    requiresAny: ["sourcing:view"],
    autoEnable: "sourcing:view",
  },
  "email:manage_templates": {
    requiresAny: ["email:view"],
    autoEnable: "email:view",
  },
  "email:manage_settings": {
    requiresAny: ["email:view"],
    autoEnable: "email:view",
  },
};

export function applyPermissionToggleWithDependencies(
  permission: Permission,
  newValue: boolean,
  isChecked: (perm: Permission) => boolean,
): Array<{ permission: Permission; granted: boolean }> {
  const updates = new Map<Permission, boolean>([[permission, newValue]]);

  if (newValue) {
    const rule = PERMISSION_DEPENDENCY_RULES[permission];
    if (rule && !rule.requiresAny.some((req) => isChecked(req))) {
      updates.set(rule.autoEnable, true);
    }
  } else {
    for (const [depPerm, rule] of Object.entries(
      PERMISSION_DEPENDENCY_RULES,
    ) as Array<[Permission, PermissionDependencyRule]>) {
      if (!rule.requiresAny.includes(permission)) continue;
      if (!isChecked(depPerm)) continue;
      const stillSatisfied = rule.requiresAny.some((req) =>
        updates.has(req) ? Boolean(updates.get(req)) : isChecked(req),
      );
      if (!stillSatisfied) {
        updates.set(depPerm, false);
      }
    }
  }

  return Array.from(updates.entries()).map(([perm, granted]) => ({
    permission: perm,
    granted,
  }));
}

export const CATEGORIES: PermissionCategory[] = [
  {
    categoryKey: "categoryOrg",
    permissions: [
      "org:view",
      "org:update",
      "org:manage_members",
      "org:manage_roles",
      "org:view_audit_log",
    ],
  },
  {
    categoryKey: "categoryJob",
    permissions: ["job:view", "job:create", "job:update", "job:delete"],
  },
  {
    categoryKey: "categoryCandidate",
    permissions: [
      "candidate:view",
      "candidate:create",
      "candidate:update",
      "candidate:delete",
      "candidate:document_upload",
      "candidate:document_download",
      "candidate:document_delete",
    ],
  },
  {
    categoryKey: "categoryApplication",
    permissions: [
      "application:view",
      "application:view_assigned",
      "application:create",
      "application:update",
      "application:update_stage",
      "application:delete",
      "application:document_upload",
      "application:document_download",
      "application:document_delete",
    ],
  },
  {
    categoryKey: "categoryInterview",
    permissions: [
      "interview:view",
      "interview:view_own",
      "interview:create",
      "interview:update",
      "interview:delete",
      "interview:scorecard_submit",
    ],
  },
  {
    categoryKey: "categorySourcing",
    permissions: [
      "sourcing:view",
      "sourcing:create",
      "sourcing:update",
      "sourcing:delete",
    ],
  },
  {
    categoryKey: "categoryEmail",
    permissions: [
      "email:view",
      "email:send",
      "email:manage_templates",
      "email:manage_settings",
    ],
  },
  {
    categoryKey: "categorySettings",
    permissions: ["settings:manage_integrations"],
  },
];
