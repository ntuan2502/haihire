import "reflect-metadata";
import {
  BadRequestException,
  ParseUUIDPipe,
  type PipeTransform,
} from "@nestjs/common";
import { ROUTE_ARGS_METADATA } from "@nestjs/common/constants";
import { AiFeatureKey } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppForbiddenException } from "../common/app-exception";
import { AiSettingsController } from "./ai-settings.controller";
import type { AiSettingsService } from "./ai-settings.service";

interface RouteArgMeta {
  index: number;
  data?: string;
  pipes?: PipeTransform[];
}

function getParamPipes(
  methodName: keyof AiSettingsController,
  paramName: string,
): PipeTransform[] {
  const metadata = Reflect.getMetadata(
    ROUTE_ARGS_METADATA,
    AiSettingsController,
    methodName,
  ) as Record<string, RouteArgMeta> | undefined;
  const entry = Object.values(metadata ?? {}).find(
    (item) => item.data === paramName,
  );
  return entry?.pipes ?? [];
}

describe("AiSettingsController route parameter validation (L-04)", () => {
  it("enforces ParseUUIDPipe on updateConnection and deleteConnection :id params", async () => {
    for (const method of ["updateConnection", "deleteConnection"] as const) {
      const pipes = getParamPipes(method, "id");
      const uuidPipe = pipes.find((p) => p instanceof ParseUUIDPipe);
      expect(uuidPipe).toBeDefined();
      await expect(
        uuidPipe!.transform("not-a-uuid", {
          type: "param",
          metatype: String,
          data: "id",
        }),
      ).rejects.toThrow(BadRequestException);
      const validId = "550e8400-e29b-41d4-a716-446655440000";
      await expect(
        uuidPipe!.transform(validId, {
          type: "param",
          metatype: String,
          data: "id",
        }),
      ).resolves.toBe(validId);
    }
  });

  it("validates testFeatureRoute :feature param for AiFeatureKey and GLOBAL_DEFAULT", () => {
    const pipes = getParamPipes("testFeatureRoute", "feature");
    const dtoPipe = pipes[0];
    expect(dtoPipe).toBeDefined();
    expect(() =>
      dtoPipe!.transform("INVALID_FEATURE", {
        type: "param",
        metatype: String,
        data: "feature",
      }),
    ).toThrow(BadRequestException);
    expect(
      dtoPipe!.transform(AiFeatureKey.APPLICATION_SCORING, {
        type: "param",
        metatype: String,
        data: "feature",
      }),
    ).toBe(AiFeatureKey.APPLICATION_SCORING);
    expect(
      dtoPipe!.transform("GLOBAL_DEFAULT", {
        type: "param",
        metatype: String,
        data: "feature",
      }),
    ).toBe("GLOBAL_DEFAULT");
  });
});

describe("AiSettingsController delegation and tenant context enforcement", () => {
  const mockAiSettingsService = {
    getStatus: vi.fn(),
    getOverview: vi.fn(),
    updatePolicy: vi.fn(),
    createConnection: vi.fn(),
    updateConnection: vi.fn(),
    deleteConnection: vi.fn(),
    testConnection: vi.fn(),
    updateFeatureRoutes: vi.fn(),
    testFeatureRoute: vi.fn(),
  };

  let controller: AiSettingsController;
  const authReq = {
    user: {
      id: "usr-1",
      email: "admin@haihire.io",
      role: "ADMIN",
      organizationId: "org-1",
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new AiSettingsController(
      mockAiSettingsService as unknown as AiSettingsService,
    );
  });

  it("throws AppForbiddenException when active organizationId is missing on user", () => {
    expect(() =>
      controller.getStatus({
        user: {
          id: "usr-1",
          email: "admin@haihire.io",
          role: "ADMIN",
          organizationId: null,
        },
      }),
    ).toThrow(AppForbiddenException);
  });

  it("delegates status, overview, policy, connection CRUD, test, and routing calls", async () => {
    const connId = "550e8400-e29b-41d4-a716-446655440000";
    mockAiSettingsService.getStatus.mockResolvedValue({ enabled: true });
    mockAiSettingsService.getOverview.mockResolvedValue({ connections: [] });
    mockAiSettingsService.updatePolicy.mockResolvedValue({ enabled: true });
    mockAiSettingsService.createConnection.mockResolvedValue({ id: connId });
    mockAiSettingsService.updateConnection.mockResolvedValue({ id: connId });
    mockAiSettingsService.deleteConnection.mockResolvedValue({ deleted: true });
    mockAiSettingsService.testConnection.mockResolvedValue({ ok: true });
    mockAiSettingsService.updateFeatureRoutes.mockResolvedValue({ routes: [] });
    mockAiSettingsService.testFeatureRoute.mockResolvedValue({ ok: true });

    await controller.getStatus(authReq);
    expect(mockAiSettingsService.getStatus).toHaveBeenCalledWith("org-1");

    await controller.getOverview(authReq);
    expect(mockAiSettingsService.getOverview).toHaveBeenCalledWith("org-1");

    await controller.updatePolicy(authReq, { enabled: true } as never);
    expect(mockAiSettingsService.updatePolicy).toHaveBeenCalledWith(
      "org-1",
      "usr-1",
      { enabled: true },
    );

    await controller.createConnection(authReq, { name: "Gemini" } as never);
    expect(mockAiSettingsService.createConnection).toHaveBeenCalledWith(
      "org-1",
      "usr-1",
      { name: "Gemini" },
    );

    await controller.updateConnection(authReq, connId, { name: "V2" } as never);
    expect(mockAiSettingsService.updateConnection).toHaveBeenCalledWith(
      "org-1",
      "usr-1",
      connId,
      { name: "V2" },
    );

    await controller.deleteConnection(authReq, connId);
    expect(mockAiSettingsService.deleteConnection).toHaveBeenCalledWith(
      "org-1",
      "usr-1",
      connId,
    );

    await controller.testConnection(authReq, { provider: "OPENAI" } as never);
    expect(mockAiSettingsService.testConnection).toHaveBeenCalledWith("org-1", {
      provider: "OPENAI",
    });

    await controller.updateFeatureRoutes(authReq, { routes: [] } as never);
    expect(mockAiSettingsService.updateFeatureRoutes).toHaveBeenCalledWith(
      "org-1",
      "usr-1",
      { routes: [] },
    );

    await controller.testFeatureRoute(
      authReq,
      AiFeatureKey.APPLICATION_SCORING,
    );
    expect(mockAiSettingsService.testFeatureRoute).toHaveBeenCalledWith(
      "org-1",
      AiFeatureKey.APPLICATION_SCORING,
    );
  });
});
