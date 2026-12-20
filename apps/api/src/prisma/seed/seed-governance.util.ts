import { Prisma, WebhookEventType, WebhookProviderType } from "@prisma/client";
import {
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  USER_SECURITY_ACTIONS,
  type OrgLanguage,
} from "@haihire/shared";
import { EncryptionService } from "../../common/encryption.service.ts";
import type { SeedClock } from "./seed-time.util.ts";

export interface InviteSeedResult {
  links: Prisma.InviteLinkCreateManyInput[];
  usages: Prisma.InviteLinkUsageCreateManyInput[];
}

export function buildInviteLinksSeed(
  orgIdx: 1 | 2,
  organizationId: string,
  creatorId: string,
  sampleMemberIds: ReadonlyArray<{ id: string; email: string }>,
  clock: SeedClock,
  detUuid: (
    ns: string,
    orgIdx: number,
    itemIdx: number,
    subIdx?: number,
  ) => string,
): InviteSeedResult {
  const tokenPrefix = orgIdx === 1 ? "seed-d1" : "seed-d2";
  const openLinkId = detUuid("1101", orgIdx, 1);
  const emailLinkId = detUuid("1101", orgIdx, 2);
  const limitLinkId = detUuid("1101", orgIdx, 3);
  const expiredLinkId = detUuid("1101", orgIdx, 4);
  const revokedLinkId = detUuid("1101", orgIdx, 5);
  const expiredOpenLinkId = detUuid("1101", orgIdx, 6);
  const revokedOpenLinkId = detUuid("1101", orgIdx, 7);

  const links: Prisma.InviteLinkCreateManyInput[] = [
    {
      id: openLinkId,
      token: `${tokenPrefix}-active-open`,
      role: "INTERVIEWER",
      invitedEmail: null,
      expiresAt: clock.daysFromNow(14),
      maxUses: 10,
      usesCount: 2,
      status: "ACTIVE",
      organizationId,
      createdById: creatorId,
      createdAt: clock.daysAgo(12),
      updatedAt: clock.daysAgo(3),
    },
    {
      id: emailLinkId,
      token: `${tokenPrefix}-active-email`,
      role: "RECRUITER",
      invitedEmail:
        orgIdx === 1 ? "new.recruiter@tun.io.vn" : "talent.lead@tun.io.vn",
      expiresAt: clock.daysFromNow(7),
      maxUses: 1,
      usesCount: 0,
      status: "ACTIVE",
      organizationId,
      createdById: creatorId,
      createdAt: clock.daysAgo(2),
      updatedAt: clock.daysAgo(2),
    },
    {
      id: limitLinkId,
      token: `${tokenPrefix}-limit-reached`,
      role: "HIRING_MANAGER",
      invitedEmail: null,
      expiresAt: clock.daysFromNow(10),
      maxUses: 3,
      usesCount: 3,
      status: "ACTIVE",
      organizationId,
      createdById: creatorId,
      createdAt: clock.daysAgo(18),
      updatedAt: clock.daysAgo(4),
    },
    {
      id: expiredLinkId,
      token: `${tokenPrefix}-expired`,
      role: "MEMBER",
      invitedEmail:
        orgIdx === 1 ? "expired.guest@tun.io.vn" : "expired.member@tun.io.vn",
      expiresAt: clock.daysAgo(5),
      maxUses: 1,
      usesCount: 0,
      status: "EXPIRED",
      organizationId,
      createdById: creatorId,
      createdAt: clock.daysAgo(20),
      updatedAt: clock.daysAgo(5),
    },
    {
      id: revokedLinkId,
      token: `${tokenPrefix}-revoked`,
      role: "RECRUITER",
      invitedEmail:
        orgIdx === 1 ? "revoked.user@tun.io.vn" : "revoked.hire@tun.io.vn",
      expiresAt: clock.daysFromNow(5),
      maxUses: 1,
      usesCount: 0,
      status: "REVOKED",
      organizationId,
      createdById: creatorId,
      createdAt: clock.daysAgo(10),
      updatedAt: clock.daysAgo(3),
    },
    {
      id: expiredOpenLinkId,
      token: `${tokenPrefix}-expired-link`,
      role: "INTERVIEWER",
      invitedEmail: null,
      expiresAt: clock.daysAgo(4),
      maxUses: 5,
      usesCount: 1,
      status: "EXPIRED",
      organizationId,
      createdById: creatorId,
      createdAt: clock.daysAgo(19),
      updatedAt: clock.daysAgo(4),
    },
    {
      id: revokedOpenLinkId,
      token: `${tokenPrefix}-revoked-link`,
      role: "RECRUITER",
      invitedEmail: null,
      expiresAt: clock.daysFromNow(12),
      maxUses: 5,
      usesCount: 0,
      status: "REVOKED",
      organizationId,
      createdById: creatorId,
      createdAt: clock.daysAgo(11),
      updatedAt: clock.daysAgo(2),
    },
  ];

  const usages: Prisma.InviteLinkUsageCreateManyInput[] = [];
  const u0 = sampleMemberIds[0] ?? {
    id: creatorId,
    email: "member1@tun.io.vn",
  };
  const u1 = sampleMemberIds[1] ?? {
    id: creatorId,
    email: "member2@tun.io.vn",
  };
  const u2 = sampleMemberIds[2] ?? {
    id: creatorId,
    email: "member3@tun.io.vn",
  };

  usages.push(
    {
      id: detUuid("1102", orgIdx, 1),
      inviteLinkId: openLinkId,
      organizationId,
      userId: u0.id,
      userEmailSnapshot: u0.email,
      usedAt: clock.daysAgo(9),
    },
    {
      id: detUuid("1102", orgIdx, 2),
      inviteLinkId: openLinkId,
      organizationId,
      userId: u1.id,
      userEmailSnapshot: u1.email,
      usedAt: clock.daysAgo(3),
    },
    {
      id: detUuid("1102", orgIdx, 3),
      inviteLinkId: limitLinkId,
      organizationId,
      userId: u0.id,
      userEmailSnapshot: u0.email,
      usedAt: clock.daysAgo(14),
    },
    {
      id: detUuid("1102", orgIdx, 4),
      inviteLinkId: limitLinkId,
      organizationId,
      userId: u1.id,
      userEmailSnapshot: u1.email,
      usedAt: clock.daysAgo(9),
    },
    {
      id: detUuid("1102", orgIdx, 5),
      inviteLinkId: limitLinkId,
      organizationId,
      userId: u2.id,
      userEmailSnapshot: u2.email,
      usedAt: clock.daysAgo(4),
    },
  );

  return { links, usages };
}

/**
 * Seeds safe non-MEMBER, non-ADMIN permission overrides so the RBAC matrix UI shows
 * customized cells without weakening E2E invariants on `thao.ngo@tun.io.vn` (MEMBER).
 */
export function buildRolePermissionOverridesSeed(
  orgIdx: 1 | 2,
  organizationId: string,
  clock: SeedClock,
  detUuid: (
    ns: string,
    orgIdx: number,
    itemIdx: number,
    subIdx?: number,
  ) => string,
): Prisma.OrganizationRolePermissionCreateManyInput[] {
  const now = clock.daysAgo(10);
  return [
    {
      id: detUuid("1103", orgIdx, 1),
      organizationId,
      role: "HIRING_MANAGER",
      permission: "job:update",
      granted: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: detUuid("1103", orgIdx, 2),
      organizationId,
      role: "RECRUITER",
      permission: "org:view_audit_log",
      granted: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: detUuid("1103", orgIdx, 3),
      organizationId,
      role: "INTERVIEWER",
      permission: "candidate:document_download",
      granted: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

/**
 * Seeds all 3 WebhookProviderType × all 3 WebhookEventType variants cleanly.
 * Uses EncryptionService for GENERIC secretToken and safe placeholder endpoints.
 */
export function buildWebhookSettingsSeed(
  orgIdx: 1 | 2,
  organizationId: string,
  actorId: string,
  clock: SeedClock,
  detUuid: (
    ns: string,
    orgIdx: number,
    itemIdx: number,
    subIdx?: number,
  ) => string,
): Prisma.OrganizationWebhookSettingCreateManyInput[] {
  const encryption = new EncryptionService();
  const encryptedSecret = encryption.encrypt(
    "whsec_demo_placeholder_token_2026",
  );

  return [
    {
      id: detUuid("1104", orgIdx, 1),
      organizationId,
      eventType: WebhookEventType.DLQ_ALERT,
      provider: WebhookProviderType.TELEGRAM,
      webhookUrl:
        "https://api.telegram.org/bot000000000:DEMO_DISABLED_TOKEN/sendMessage",
      secretToken: null,
      chatId: "-1002026000101",
      isEnabled: false,
      createdBy: actorId,
      updatedBy: actorId,
      createdAt: clock.daysAgo(22),
      updatedAt: clock.daysAgo(5),
    },
    {
      id: detUuid("1104", orgIdx, 2),
      organizationId,
      eventType: WebhookEventType.JOB_POSTED,
      provider: WebhookProviderType.DISCORD,
      webhookUrl:
        "https://discord.com/api/webhooks/000000000000000000/demo-disabled",
      secretToken: null,
      chatId: null,
      isEnabled: true,
      createdBy: actorId,
      updatedBy: actorId,
      createdAt: clock.daysAgo(18),
      updatedAt: clock.daysAgo(4),
    },
    {
      id: detUuid("1104", orgIdx, 3),
      organizationId,
      eventType: WebhookEventType.ORPHAN_SPIKE,
      provider: WebhookProviderType.GENERIC,
      webhookUrl: "https://hooks.example.com/haihire/orphan-spike",
      secretToken: encryptedSecret,
      chatId: null,
      isEnabled: false,
      createdBy: actorId,
      updatedBy: actorId,
      createdAt: clock.daysAgo(15),
      updatedAt: clock.daysAgo(2),
    },
  ];
}

export function buildOrgAuditLogsSeed(
  orgIdx: 1 | 2,
  organizationId: string,
  locale: OrgLanguage,
  actor: { id: string; name: string; email: string },
  secondaryActor: { id: string; name: string; email: string },
  targets: {
    jobId: string;
    jobTitle: string;
    candidateId: string;
    candidateName: string;
    appId: string;
    interviewId: string;
    linkId: string;
  },
  clock: SeedClock,
  detUuid: (
    ns: string,
    orgIdx: number,
    itemIdx: number,
    subIdx?: number,
  ) => string,
): Prisma.OrganizationAuditLogCreateManyInput[] {
  const isVi = locale === "vi";
  const entries: Array<{
    action: string;
    resource: string;
    targetId: string | null;
    targetLabel: string | null;
    daysAgo: number;
    changes: Array<{ field: string; before: unknown; after: unknown }> | null;
    useSecondary?: boolean;
  }> = [
    {
      action: AUDIT_ACTIONS.ORG_LOCALIZATION_UPDATED,
      resource: AUDIT_RESOURCES.ORGANIZATION,
      targetId: organizationId,
      targetLabel: orgIdx === 1 ? "Demo 1" : "Demo 2",
      daysAgo: 26,
      changes: [
        {
          field: "auditLogRetentionDays",
          before: null,
          after: orgIdx === 1 ? 90 : 180,
        },
      ],
    },
    {
      action: AUDIT_ACTIONS.MEMBER_ROLE_CHANGED,
      resource: AUDIT_RESOURCES.MEMBER,
      targetId: secondaryActor.id,
      targetLabel: secondaryActor.name,
      daysAgo: 24,
      changes: [{ field: "role", before: "MEMBER", after: "RECRUITER" }],
    },
    {
      action: AUDIT_ACTIONS.INVITE_CREATED,
      resource: AUDIT_RESOURCES.INVITATION,
      targetId: detUuid("1101", orgIdx, 1),
      targetLabel:
        orgIdx === 1 ? "Link mời Interviewer" : "Interviewer Invite Link",
      daysAgo: 21,
      changes: [{ field: "maxUses", before: null, after: 10 }],
    },
    {
      action: AUDIT_ACTIONS.ROLE_PERMISSIONS_UPDATED,
      resource: AUDIT_RESOURCES.ROLE_PERMISSIONS,
      targetId: "HIRING_MANAGER",
      targetLabel: "HIRING_MANAGER",
      daysAgo: 19,
      changes: [{ field: "job:update", before: false, after: true }],
    },
    {
      action: AUDIT_ACTIONS.EMAIL_FLOW_UPDATED,
      resource: AUDIT_RESOURCES.EMAIL,
      targetId: "APPLICATION_RECEIVED",
      targetLabel: isVi
        ? "Tự động gửi xác nhận hồ sơ"
        : "Application Received Flow",
      daysAgo: 17,
      changes: [{ field: "enabled", before: false, after: true }],
    },
    {
      action: AUDIT_ACTIONS.WEBHOOK_CREATED,
      resource: AUDIT_RESOURCES.WEBHOOK,
      targetId: detUuid("1104", orgIdx, 2),
      targetLabel: "Discord - JOB_POSTED",
      daysAgo: 15,
      changes: [{ field: "isEnabled", before: false, after: true }],
    },
    {
      action: AUDIT_ACTIONS.AI_SETTINGS_UPDATED,
      resource: AUDIT_RESOURCES.AI,
      targetId: organizationId,
      targetLabel: isVi ? "Cấu hình AI Gateway" : "AI Gateway Policy",
      daysAgo: 13,
      changes: [
        { field: "defaultRouteMode", before: "SINGLE", after: "FAILOVER" },
      ],
    },
    {
      action: AUDIT_ACTIONS.JOB_STATUS_CHANGED,
      resource: AUDIT_RESOURCES.JOB,
      targetId: targets.jobId,
      targetLabel: targets.jobTitle,
      daysAgo: 11,
      changes: [{ field: "status", before: "DRAFT", after: "PUBLISHED" }],
      useSecondary: true,
    },
    {
      action: AUDIT_ACTIONS.CANDIDATE_UPDATED,
      resource: AUDIT_RESOURCES.CANDIDATE,
      targetId: targets.candidateId,
      targetLabel: targets.candidateName,
      daysAgo: 9,
      changes: [
        {
          field: "phone",
          before: null,
          after: orgIdx === 1 ? "0901234567" : "+14155550199",
        },
      ],
      useSecondary: true,
    },
    {
      action: AUDIT_ACTIONS.APPLICATION_STAGE_CHANGED,
      resource: AUDIT_RESOURCES.APPLICATION,
      targetId: targets.appId,
      targetLabel: `${targets.candidateName} → ${targets.jobTitle}`,
      daysAgo: 7,
      changes: [{ field: "stage", before: "APPLIED", after: "INTERVIEW" }],
      useSecondary: true,
    },
    {
      action: AUDIT_ACTIONS.INTERVIEW_SCHEDULED,
      resource: AUDIT_RESOURCES.INTERVIEW,
      targetId: targets.interviewId,
      targetLabel: targets.candidateName,
      daysAgo: 5,
      changes: [{ field: "format", before: null, after: "MEET" }],
    },
    {
      action: AUDIT_ACTIONS.SOURCING_LINK_CREATED,
      resource: AUDIT_RESOURCES.SOURCING_LINK,
      targetId: targets.linkId,
      targetLabel: isVi ? "Chiến dịch LinkedIn Q4" : "LinkedIn Q4 Campaign",
      daysAgo: 4,
      changes: [{ field: "isActive", before: null, after: true }],
    },
    {
      action: AUDIT_ACTIONS.ORG_AUDIT_RETENTION_UPDATED,
      resource: AUDIT_RESOURCES.SYSTEM,
      targetId: organizationId,
      targetLabel: isVi
        ? "Chính sách lưu trữ Audit Log"
        : "Audit Retention Policy",
      daysAgo: 2,
      changes: [
        { field: "retentionDays", before: 30, after: orgIdx === 1 ? 90 : 180 },
      ],
    },
  ];

  const userAgents = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15",
  ];

  return entries.map((e, idx) => {
    const who = e.useSecondary ? secondaryActor : actor;
    return {
      id: detUuid("1003", orgIdx, idx + 1),
      organizationId,
      actorId: who.id,
      action: e.action,
      resource: e.resource,
      targetId: e.targetId,
      targetLabel: e.targetLabel,
      actorNameSnapshot: who.name,
      actorEmailSnapshot: who.email,
      changes: e.changes as unknown as Prisma.InputJsonValue,
      metadata: { seeded: true } as Prisma.InputJsonValue,
      ipAddress: idx % 2 === 0 ? "113.161.72.14" : "10.0.14.22",
      userAgent: userAgents[idx % userAgents.length],
      requestId: `req-seed-${orgIdx}-${(idx + 1).toString().padStart(3, "0")}`,
      createdAt: clock.daysAgo(e.daysAgo, idx % 6),
    };
  });
}

export function buildPlatformAuditLogsSeed(
  adminId: string,
  demo1OrgId: string,
  demo2OrgId: string,
  clock: SeedClock,
): Prisma.PlatformAuditLogCreateManyInput[] {
  return [
    {
      id: "00000000-1201-4000-8000-000000000001",
      organizationId: demo1OrgId,
      actorId: adminId,
      action: "ORG_CREATED",
      resource: "ORGANIZATION",
      metadata: { slug: "demo-1", seeded: true } as Prisma.InputJsonValue,
      createdAt: clock.daysAgo(90),
    },
    {
      id: "00000000-1201-4000-8000-000000000002",
      organizationId: demo2OrgId,
      actorId: adminId,
      action: "ORG_CREATED",
      resource: "ORGANIZATION",
      metadata: { slug: "demo-2", seeded: true } as Prisma.InputJsonValue,
      createdAt: clock.daysAgo(88),
    },
    {
      id: "00000000-1201-4000-8000-000000000003",
      organizationId: demo1OrgId,
      actorId: adminId,
      action: "ORG_AUDIT_RETENTION_UPDATED",
      resource: "SYSTEM",
      metadata: { retentionDays: 90 } as Prisma.InputJsonValue,
      createdAt: clock.daysAgo(14),
    },
    {
      id: "00000000-1201-4000-8000-000000000004",
      organizationId: demo2OrgId,
      actorId: adminId,
      action: "ORG_AUDIT_RETENTION_UPDATED",
      resource: "SYSTEM",
      metadata: { retentionDays: 180 } as Prisma.InputJsonValue,
      createdAt: clock.daysAgo(10),
    },
  ];
}

export function buildUserSessionsAndLogsSeed(
  userIds: readonly string[],
  clock: SeedClock,
): {
  sessions: Prisma.UserSessionCreateManyInput[];
  securityLogs: Prisma.UserSecurityLogCreateManyInput[];
} {
  const sessions: Prisma.UserSessionCreateManyInput[] = [];
  const securityLogs: Prisma.UserSecurityLogCreateManyInput[] = [];

  userIds.forEach((userId, uIdx) => {
    const baseHex = (uIdx + 1).toString(16).padStart(4, "0");
    sessions.push(
      {
        id: `00000000-1301-4000-8000-00000000${baseHex}`,
        userId,
        ipAddress: "113.161.72.14",
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36",
        lastActiveAt: clock.hoursAgo(1),
        expiresAt: clock.daysFromNow(7),
        revokedAt: null,
        createdAt: clock.daysAgo(2),
      },
      {
        id: `00000000-1302-4000-8000-00000000${baseHex}`,
        userId,
        ipAddress: "171.244.19.88",
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 Safari/604.1",
        lastActiveAt: clock.hoursAgo(8),
        expiresAt: clock.daysFromNow(5),
        revokedAt: null,
        createdAt: clock.daysAgo(4),
      },
      {
        id: `00000000-1303-4000-8000-00000000${baseHex}`,
        userId,
        ipAddress: "203.113.131.5",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) Firefox/132.0",
        lastActiveAt: clock.daysAgo(6),
        expiresAt: clock.daysFromNow(1),
        revokedAt: clock.daysAgo(5),
        createdAt: clock.daysAgo(9),
      },
    );

    const logDefs: Array<{
      action: string;
      status: string;
      daysAgo: number;
      ip: string;
    }> = [
      {
        action: USER_SECURITY_ACTIONS.AUTH_LOGIN,
        status: "SUCCESS",
        daysAgo: 0.1,
        ip: "113.161.72.14",
      },
      {
        action: USER_SECURITY_ACTIONS.AUTH_LOGIN_FAILED,
        status: "FAILED",
        daysAgo: 1,
        ip: "45.12.88.10",
      },
      {
        action: USER_SECURITY_ACTIONS.AUTH_LOGOUT,
        status: "SUCCESS",
        daysAgo: 3,
        ip: "171.244.19.88",
      },
      {
        action: USER_SECURITY_ACTIONS.ACCOUNT_PROFILE_UPDATED,
        status: "SUCCESS",
        daysAgo: 4,
        ip: "113.161.72.14",
      },
      {
        action: USER_SECURITY_ACTIONS.AUTH_SESSION_REVOKED,
        status: "SUCCESS",
        daysAgo: 5,
        ip: "113.161.72.14",
      },
      {
        action: USER_SECURITY_ACTIONS.AUTH_PASSWORD_CHANGED,
        status: "SUCCESS",
        daysAgo: 12,
        ip: "113.161.72.14",
      },
    ];

    logDefs.forEach((l, lIdx) => {
      const lHex = (uIdx * 10 + lIdx + 1).toString(16).padStart(6, "0");
      securityLogs.push({
        id: `00000000-1310-4000-8000-000000${lHex}`,
        userId,
        action: l.action,
        status: l.status,
        ipAddress: l.ip,
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36",
        requestId: `req-sec-${uIdx + 1}-${lIdx + 1}`,
        metadata: { source: "seed" } as Prisma.InputJsonValue,
        createdAt: clock.daysAgo(l.daysAgo),
      });
    });
  });

  return { sessions, securityLogs };
}

/**
 * Seeds 2 soft-deleted organizations owned by admin@tun.io.vn so `/account`'s
 * DeletedOrganizationsCard displays both:
 * 1) Expiring soon (5 days remaining, slugAvailable: true)
 * 2) Slug conflict (20 days remaining, slug: "demo-1", slugAvailable: false)
 */
export function buildDeletedOrganizationsSeed(
  globalAdminId: string,
  clock: SeedClock,
): Prisma.OrganizationCreateManyInput[] {
  return [
    {
      id: "00000000-0000-4000-8000-000000000091",
      name: "Demo Archive Studio",
      slug: "demo-archive-studio",
      ownerId: globalAdminId,
      defaultLanguage: "vi",
      timezone: "Asia/Ho_Chi_Minh",
      dateFormat: "DD/MM/YYYY",
      timeFormat: "24H",
      nameDisplayOrder: "LAST_FIRST",
      defaultCurrency: "VND",
      deletedAt: clock.daysAgo(25),
      deletedById: globalAdminId,
      createdAt: clock.daysAgo(140),
      updatedAt: clock.daysAgo(25),
    },
    {
      id: "00000000-0000-4000-8000-000000000092",
      name: "Demo Legacy Corp",
      slug: "demo-1",
      ownerId: globalAdminId,
      defaultLanguage: "en",
      timezone: "UTC",
      dateFormat: "MM/DD/YYYY",
      timeFormat: "12H",
      nameDisplayOrder: "FIRST_LAST",
      defaultCurrency: "USD",
      deletedAt: clock.daysAgo(10),
      deletedById: globalAdminId,
      createdAt: clock.daysAgo(160),
      updatedAt: clock.daysAgo(10),
    },
  ];
}
