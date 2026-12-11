import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  Role,
  type NotificationKind,
} from "@haihire/shared";
import type { PermissionResolverService } from "../auth/permission-resolver.service";
import type { PrismaService } from "../prisma/prisma.service";

export interface NotificationEvent {
  organizationId: string;
  userId: string;
  kind: NotificationKind;
  resourceId: string;
}

export async function resolveNotificationRecipient(
  prisma: PrismaService,
  permissions: PermissionResolverService,
  event: NotificationEvent,
) {
  const { organizationId, userId, kind } = event;
  const identity = { organizationId, userId };
  const [membership, org, preferences, user] = await Promise.all([
    prisma.organizationMember.findUnique({
      where: { organizationId_userId: identity },
      select: { role: true },
    }),
    prisma.organization.findFirst({
      where: { id: organizationId, deletedAt: null },
      select: { id: true, ownerId: true },
    }),
    prisma.notificationPreference.findUnique({
      where: { organizationId_userId: identity },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, preferredLanguage: true },
    }),
  ]);
  if (!org) return null;
  const owned = org.ownerId === userId;
  const role = owned ? Role.ADMIN : membership?.role;
  const application = kind === "applicationReceived";
  if (!user || !role) return null;

  const canReceive = application
    ? await permissions.resolvePermission(
        organizationId,
        role,
        "application:view",
      )
    : (await permissions.resolvePermission(
        organizationId,
        role,
        "interview:view",
      )) ||
      (await permissions.resolvePermission(
        organizationId,
        role,
        "interview:view_own",
      ));
  if (!canReceive) return null;

  const options = preferences ?? DEFAULT_NOTIFICATION_PREFERENCES;
  return {
    user,
    website: application
      ? options.applicationWebsite
      : options.interviewWebsite,
    email: application ? options.applicationEmail : options.interviewEmail,
  };
}
