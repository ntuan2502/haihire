import "reflect-metadata";
import { GUARDS_METADATA, ROUTE_ARGS_METADATA } from "@nestjs/common/constants";
import { ParseUUIDPipe } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { ActiveTenantGuard } from "../common/guards/active-tenant.guard";
import { TrashController } from "./trash.controller";
import type { TrashService } from "./trash.service";

describe("TrashController", () => {
  const mockTrashService = {
    listTrash: vi.fn(),
    restoreItem: vi.fn(),
  };

  let controller: TrashController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new TrashController(
      mockTrashService as unknown as TrashService,
    );
  });

  it("applies JwtAuthGuard and ActiveTenantGuard at controller level and ParseUUIDPipe v4 on :id", () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, TrashController);
    expect(guards).toEqual([JwtAuthGuard, ActiveTenantGuard]);

    const metadata = Reflect.getMetadata(
      ROUTE_ARGS_METADATA,
      TrashController,
      "restoreItem",
    ) as Record<string, { data?: string; pipes?: unknown[] }>;
    const idMeta = Object.values(metadata).find((m) => m.data === "id");
    expect(idMeta?.pipes?.some((p) => p instanceof ParseUUIDPipe)).toBe(true);
  });

  it("listTrash delegates organization context, ownership flag, type filter, and pagination", async () => {
    mockTrashService.listTrash.mockResolvedValue({ items: [], total: 0 });
    const res = await controller.listTrash(
      { user: { organizationId: "org-1", role: "ADMIN", isOwner: true } },
      { type: "job", page: 2, limit: 15 },
    );

    expect(mockTrashService.listTrash).toHaveBeenCalledWith(
      "org-1",
      "ADMIN",
      true,
      "job",
      2,
      15,
    );
    expect(res).toEqual({ items: [], total: 0 });
  });

  it("restoreItem delegates actor id, role, entityType, and UUID id", async () => {
    mockTrashService.restoreItem.mockResolvedValue({ restored: true });
    const id = "550e8400-e29b-41d4-a716-446655440000";
    const res = await controller.restoreItem(
      {
        user: {
          id: "usr-1",
          organizationId: "org-1",
          role: "RECRUITER",
        },
      },
      "candidate",
      id,
    );

    expect(mockTrashService.restoreItem).toHaveBeenCalledWith(
      "org-1",
      "usr-1",
      "RECRUITER",
      false,
      "candidate",
      id,
    );
    expect(res).toEqual({ restored: true });
  });
});
