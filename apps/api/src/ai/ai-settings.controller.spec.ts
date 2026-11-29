import "reflect-metadata";
import {
  BadRequestException,
  ParseEnumPipe,
  ParseUUIDPipe,
  type PipeTransform,
} from "@nestjs/common";
import { ROUTE_ARGS_METADATA } from "@nestjs/common/constants";
import { AiFeatureKey } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { AiSettingsController } from "./ai-settings.controller";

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

  it("enforces ParseEnumPipe(AiFeatureKey) on testFeatureRoute :feature param", async () => {
    const pipes = getParamPipes("testFeatureRoute", "feature");
    const enumPipe = pipes.find((p) => p instanceof ParseEnumPipe);
    expect(enumPipe).toBeDefined();
    await expect(
      enumPipe!.transform("INVALID_FEATURE", {
        type: "param",
        metatype: String,
        data: "feature",
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      enumPipe!.transform(AiFeatureKey.APPLICATION_SCORING, {
        type: "param",
        metatype: String,
        data: "feature",
      }),
    ).resolves.toBe(AiFeatureKey.APPLICATION_SCORING);
  });
});
