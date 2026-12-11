import { describe, expect, it, vi } from "vitest";
import { Role } from "@haihire/shared";
import { NotificationsService } from "./notifications.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { PermissionResolverService } from "../auth/permission-resolver.service";
import type { EventsService } from "../events/events.service";
import type { Queue } from "bullmq";

function setup(website: boolean, email: boolean, allowed = true) {
  const create = vi.fn();
  const add = vi.fn();
  const emit = vi.fn();
  const tx = {
    organizationMember: {
      findUnique: vi.fn().mockResolvedValue({ role: Role.RECRUITER }),
    },
    organization: {
      findFirst: vi
        .fn()
        .mockResolvedValue({ id: "org-1", ownerId: "user-owner" }),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({ email: "member@example.com" }),
    },
    notificationPreference: {
      findUnique: vi.fn().mockResolvedValue({
        applicationWebsite: website,
        applicationEmail: email,
        interviewWebsite: website,
        interviewEmail: email,
      }),
    },
    notification: { create },
  };
  const withTenantRls = vi.fn(async (_orgId, execute) => execute(tx));
  const resolvePermission = vi.fn().mockResolvedValue(allowed);
  const service = new NotificationsService(
    { withTenantRls } as unknown as PrismaService,
    { resolvePermission } as unknown as PermissionResolverService,
    { add } as unknown as Queue,
    { emit } as unknown as EventsService,
  );
  return { service, tx, create, add, emit, withTenantRls, resolvePermission };
}

describe("NotificationsService", () => {
  it.each([
    [true, false],
    [false, true],
    [true, true],
    [false, false],
  ])(
    "uses the website (%s) and email (%s) preferences independently",
    async (website, email) => {
      const {
        service,
        tx,
        create,
        add,
        emit,
        withTenantRls,
        resolvePermission,
      } = setup(website, email);
      await service.publish(
        "org-1",
        "user-1",
        "interviewChanged",
        "interview-1",
        "rev-1",
      );

      expect(withTenantRls).toHaveBeenCalledWith("org-1", expect.any(Function));
      expect(tx.organizationMember.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationId_userId: {
              organizationId: "org-1",
              userId: "user-1",
            },
          },
        }),
      );
      expect(resolvePermission).toHaveBeenCalledWith(
        "org-1",
        Role.RECRUITER,
        "interview:view",
      );
      expect(create).toHaveBeenCalledTimes(website ? 1 : 0);
      expect(add).toHaveBeenCalledTimes(email ? 1 : 0);
      expect(emit).toHaveBeenCalledTimes(website ? 1 : 0);
      if (website) {
        expect(emit).toHaveBeenCalledWith({
          type: "NOTIFICATIONS_CHANGED",
          targetUserId: "user-1",
          organizationId: "org-1",
        });
      }
    },
  );

  it("skips both channels when the member lacks access", async () => {
    const { service, create, add, emit } = setup(true, true, false);
    await service.publish(
      "org-1",
      "user-1",
      "interviewScheduled",
      "interview-1",
    );
    expect(create).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it("uses the same queue job key when publishing the same email revision again", async () => {
    const { service, add } = setup(false, true);
    await service.publish(
      "org-1",
      "user-1",
      "interviewChanged",
      "interview-1",
      "rev-1",
    );
    await service.publish(
      "org-1",
      "user-1",
      "interviewChanged",
      "interview-1",
      "rev-1",
    );
    await service.publish(
      "org-1",
      "user-1",
      "interviewChanged",
      "interview-1",
      "rev-2",
    );
    expect(add.mock.calls[0][2].jobId).toBe(add.mock.calls[1][2].jobId);
    expect(add.mock.calls[0][2].jobId).not.toBe(add.mock.calls[2][2].jobId);
  });

  it("skips delivery when the organization is soft-deleted", async () => {
    const { service, tx, create, add, emit } = setup(true, true);
    tx.organization.findFirst = vi.fn().mockResolvedValue(null);
    await service.publish("org-1", "user-1", "interviewScheduled", "intv-1");
    expect(create).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it("delivers interview notifications when user holds interview:view_own without interview:view, and rejects applicationReceived without application:view", async () => {
    const { service, create, add, resolvePermission } = setup(true, true);
    resolvePermission.mockImplementation(
      async (_orgId: string, _role: Role, perm: string) =>
        perm === "interview:view_own" || perm === "application:view_assigned",
    );

    await service.publish("org-1", "user-1", "interviewScheduled", "intv-1");
    expect(create).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledTimes(1);

    await service.publish("org-1", "user-1", "applicationReceived", "app-1");
    expect(create).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledTimes(1);
  });
});
