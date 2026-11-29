import "reflect-metadata";
import {
  BadRequestException,
  ParseEnumPipe,
  type PipeTransform,
} from "@nestjs/common";
import { ROUTE_ARGS_METADATA } from "@nestjs/common/constants";
import { EmailFlowKey, EmailTemplateType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { DtoPipe } from "../common/dto-validation.pipe";
import { UpdateEmailSettingDto } from "./dto/update-setting.dto";
import { EmailController } from "./email.controller";

interface RouteArgMeta {
  index: number;
  data?: string;
  pipes?: PipeTransform[];
}

function getParamPipes(
  methodName: keyof EmailController,
  paramName: string,
): PipeTransform[] {
  const metadata = Reflect.getMetadata(
    ROUTE_ARGS_METADATA,
    EmailController,
    methodName,
  ) as Record<string, RouteArgMeta> | undefined;
  const entry = Object.values(metadata ?? {}).find(
    (item) => item.data === paramName,
  );
  return entry?.pipes ?? [];
}

describe("EmailController route parameter validation (L-04)", () => {
  it("enforces ParseEnumPipe(EmailTemplateType) on updateTemplateByType :type param", async () => {
    const pipes = getParamPipes("updateTemplateByType", "type");
    const enumPipe = pipes.find((p) => p instanceof ParseEnumPipe);
    expect(enumPipe).toBeDefined();
    await expect(
      enumPipe!.transform("UNKNOWN_TEMPLATE", {
        type: "param",
        metatype: String,
        data: "type",
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      enumPipe!.transform(EmailTemplateType.INTERVIEW_INVITATION, {
        type: "param",
        metatype: String,
        data: "type",
      }),
    ).resolves.toBe(EmailTemplateType.INTERVIEW_INVITATION);
  });

  it("enforces ParseEnumPipe(EmailFlowKey) on updateFlow :flowKey param", async () => {
    const pipes = getParamPipes("updateFlow", "flowKey");
    const enumPipe = pipes.find((p) => p instanceof ParseEnumPipe);
    expect(enumPipe).toBeDefined();
    await expect(
      enumPipe!.transform("NOT_A_FLOW", {
        type: "param",
        metatype: String,
        data: "flowKey",
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      enumPipe!.transform(EmailFlowKey.INTERVIEW_SCHEDULED, {
        type: "param",
        metatype: String,
        data: "flowKey",
      }),
    ).resolves.toBe(EmailFlowKey.INTERVIEW_SCHEDULED);
  });

  it("validates UpdateEmailSettingDto bounds, provider enum, and email format (M-05)", async () => {
    const pipe = DtoPipe(UpdateEmailSettingDto);

    await expect(
      pipe.transform(
        { provider: "MALICIOUS_PROVIDER" },
        { type: "body", metatype: UpdateEmailSettingDto },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      pipe.transform(
        { smtpPort: 70000 },
        { type: "body", metatype: UpdateEmailSettingDto },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      pipe.transform(
        { fromEmail: "not-an-email" },
        { type: "body", metatype: UpdateEmailSettingDto },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      pipe.transform(
        { provider: "SMTP", smtpPort: 2525, fromEmail: "" },
        { type: "body", metatype: UpdateEmailSettingDto },
      ),
    ).resolves.toMatchObject({ provider: "SMTP", smtpPort: 2525 });
  });
});
