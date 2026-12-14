import { describe, expect, it, vi } from "vitest";
import { Role } from "@haihire/shared";
import { NotificationsInboxService } from "./notifications-inbox.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { PermissionResolverService } from "../auth/permission-resolver.service";

describe("NotificationsInboxService", () => {
  it("scopes historical application and interview notifications to current assignments while keeping cancellation notices", async () => {
    const findManyNotifications = vi.fn().mockResolvedValue([
      {
        id: "notif-1",
        kind: "applicationReceived",
        resourceId: "app-assigned",
        createdAt: new Date("2026-12-10T10:00:00Z"),
        readAt: null,
      },
      {
        id: "notif-cancelled",
        kind: "interviewCancelled",
        resourceId: "intv-old|app-unassigned|2026-12-12T10:00:00Z|1",
        createdAt: new Date("2026-12-10T09:00:00Z"),
        readAt: null,
      },
    ]);
    const countNotifications = vi.fn().mockResolvedValue(2);

    const tx = {
      organization: {
        findUnique: vi.fn().mockResolvedValue({ nameOrder: "WESTERN" }),
      },
      application: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ id: "app-assigned" }])
          .mockResolvedValueOnce([
            {
              id: "app-assigned",
              candidate: {
                displayName: "Alice",
                firstName: "Alice",
                lastName: "A",
              },
              job: { title: "Engineer" },
            },
          ]),
      },
      interview: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ id: "intv-own" }])
          .mockResolvedValueOnce([]),
      },
      notification: {
        findMany: findManyNotifications,
        count: countNotifications,
      },
    };

    const prisma = {
      withTenantRls: vi.fn(
        async (_orgId: string, fn: (t: typeof tx) => unknown) => fn(tx),
      ),
    } as unknown as PrismaService;

    const permissions = {
      resolvePermission: vi.fn(
        async (_orgId: string, _role: Role, perm: string) =>
          perm === "application:view_assigned" || perm === "interview:view_own",
      ),
    } as unknown as PermissionResolverService;

    const service = new NotificationsInboxService(prisma, permissions);
    const result = await service.list({
      id: "member-1",
      organizationId: "org-1",
      role: Role.MEMBER,
    });

    expect(result.total).toBe(2);
    expect(findManyNotifications).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([
            {
              kind: "applicationReceived",
              resourceId: { in: ["app-assigned"] },
            },
            { kind: "interviewScheduled", resourceId: { in: ["intv-own"] } },
            { kind: "interviewChanged", resourceId: { in: ["intv-own"] } },
            { kind: "interviewCancelled" },
          ]),
        }),
      }),
    );
    expect(tx.application.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          interviews: {
            some: {
              interviewerId: "member-1",
              deletedAt: null,
            },
          },
        }),
      }),
    );
  });
});
