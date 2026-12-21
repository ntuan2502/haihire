import "reflect-metadata";
import {
  BadRequestException,
  ParseEnumPipe,
  type PipeTransform,
} from "@nestjs/common";
import { ROUTE_ARGS_METADATA } from "@nestjs/common/constants";
import { EmailFlowKey, EmailTemplateType } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { updateEmailSettingSchema } from "@haihire/shared";
import { DtoPipe } from "../common/dto-validation.pipe";
import { EmailController } from "./email.controller";
import type { EmailService } from "./email.service";
import { AVAILABLE_VARIABLES } from "./variable-registry";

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

  it("validates updateEmailSettingSchema bounds, provider enum, and email format (M-05)", () => {
    const pipe = DtoPipe(updateEmailSettingSchema);

    expect(() =>
      pipe.transform({ provider: "MALICIOUS_PROVIDER" }, { type: "body" }),
    ).toThrow(BadRequestException);

    expect(() => pipe.transform({ smtpPort: 70000 }, { type: "body" })).toThrow(
      BadRequestException,
    );

    expect(() =>
      pipe.transform({ fromEmail: "not-an-email" }, { type: "body" }),
    ).toThrow(BadRequestException);

    expect(() => pipe.transform({ fromEmail: 123 }, { type: "body" })).toThrow(
      BadRequestException,
    );

    expect(() =>
      pipe.transform({ fromEmail: " ".repeat(255) }, { type: "body" }),
    ).toThrow(BadRequestException);

    expect(
      pipe.transform(
        { provider: "SMTP", smtpPort: 2525, fromEmail: "" },
        { type: "body" },
      ),
    ).toMatchObject({ provider: "SMTP", smtpPort: 2525 });

    expect(
      pipe.transform({ fromEmail: "hr@haihire.local" }, { type: "body" }),
    ).toMatchObject({ fromEmail: "hr@haihire.local" });
  });

  it("accepts null to clear nullable SMTP/API email settings fields", () => {
    const pipe = DtoPipe(updateEmailSettingSchema);
    const result = pipe.transform(
      {
        smtpHost: null,
        smtpPort: null,
        smtpUser: null,
        smtpPass: null,
        resendApiKey: null,
        sendgridApiKey: null,
      },
      { type: "body" },
    );
    expect(result).toEqual({
      smtpHost: null,
      smtpPort: null,
      smtpUser: null,
      smtpPass: null,
      resendApiKey: null,
      sendgridApiKey: null,
    });
  });

  it("rejects unrecognized fields on updateEmailSettingSchema", () => {
    const pipe = DtoPipe(updateEmailSettingSchema);
    expect(() =>
      pipe.transform({ smtpPassword: "secret" }, { type: "body" }),
    ).toThrow(BadRequestException);
  });
});

describe("EmailController endpoint delegation", () => {
  const mockEmailService = {
    getTemplates: vi.fn(),
    createTemplate: vi.fn(),
    duplicateTemplate: vi.fn(),
    updateTemplate: vi.fn(),
    deleteTemplate: vi.fn(),
    getFlows: vi.fn(),
    updateFlow: vi.fn(),
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    sendEmail: vi.fn(),
    sendTestEmail: vi.fn(),
    getLogs: vi.fn(),
  };

  let controller: EmailController;
  const userReq = {
    user: {
      id: "usr-1",
      name: "Admin User",
      email: "admin@haihire.io",
      organizationId: "org-1",
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new EmailController(
      mockEmailService as unknown as EmailService,
    );
  });

  it("returns static AVAILABLE_VARIABLES registry", () => {
    expect(controller.getVariables()).toBe(AVAILABLE_VARIABLES);
  });

  it("delegates template, flow, settings, send, and logs endpoints to EmailService", async () => {
    const tplId = "550e8400-e29b-41d4-a716-446655440000";

    controller.getTemplates(userReq, "org-1");
    expect(mockEmailService.getTemplates).toHaveBeenCalledWith(
      "org-1",
      "org-1",
    );

    controller.createTemplate({ name: "Custom" } as never, userReq, "org-1");
    expect(mockEmailService.createTemplate).toHaveBeenCalledWith(
      "org-1",
      { name: "Custom" },
      "org-1",
      "usr-1",
    );

    controller.duplicateTemplate(
      tplId,
      { name: "Copy" } as never,
      userReq,
      "org-1",
    );
    expect(mockEmailService.duplicateTemplate).toHaveBeenCalledWith(
      "org-1",
      tplId,
      { name: "Copy" },
      "org-1",
      "usr-1",
    );

    controller.updateTemplateByType(
      EmailTemplateType.CUSTOM,
      { subject: "Sub" } as never,
      userReq,
      "org-1",
    );
    expect(mockEmailService.updateTemplate).toHaveBeenCalledWith(
      "org-1",
      EmailTemplateType.CUSTOM,
      { subject: "Sub" },
      "org-1",
      "usr-1",
    );

    controller.updateTemplate(
      tplId,
      { subject: "S2" } as never,
      userReq,
      "org-1",
    );
    expect(mockEmailService.updateTemplate).toHaveBeenLastCalledWith(
      "org-1",
      tplId,
      { subject: "S2" },
      "org-1",
      "usr-1",
    );

    controller.deleteTemplate(tplId, userReq, "org-1");
    expect(mockEmailService.deleteTemplate).toHaveBeenCalledWith(
      "org-1",
      tplId,
      "org-1",
      "usr-1",
    );

    controller.getFlows(userReq, "org-1");
    expect(mockEmailService.getFlows).toHaveBeenCalledWith("org-1", "org-1");

    controller.updateFlow(
      EmailFlowKey.INTERVIEW_SCHEDULED,
      { enabled: true } as never,
      userReq,
      "org-1",
    );
    expect(mockEmailService.updateFlow).toHaveBeenCalledWith(
      "org-1",
      EmailFlowKey.INTERVIEW_SCHEDULED,
      { enabled: true },
      "org-1",
      "usr-1",
    );

    controller.getSettings(userReq, "org-1");
    expect(mockEmailService.getSettings).toHaveBeenCalledWith("org-1", "org-1");

    controller.updateSettings({ provider: "SMTP" } as never, userReq, "org-1");
    expect(mockEmailService.updateSettings).toHaveBeenCalledWith(
      "org-1",
      { provider: "SMTP" },
      "org-1",
      "usr-1",
    );

    controller.sendEmail({ to: "a@b.io" } as never, userReq, "org-1");
    expect(mockEmailService.sendEmail).toHaveBeenCalledWith(
      { to: "a@b.io", isAutomated: false },
      "org-1",
      userReq.user,
      "org-1",
    );

    controller.sendTestEmail({ to: "test@b.io" } as never, userReq, "org-1");
    expect(mockEmailService.sendTestEmail).toHaveBeenCalledWith(
      { to: "test@b.io" },
      "org-1",
      userReq.user,
      "org-1",
    );

    controller.getLogs(userReq, {
      organizationId: "org-1",
      candidateId: "c-1",
      page: 2,
      limit: 10,
      search: "offer",
      status: "SENT",
    } as never);
    expect(mockEmailService.getLogs).toHaveBeenCalledWith(
      "org-1",
      {
        candidateId: "c-1",
        page: 2,
        limit: 10,
        search: "offer",
        status: "SENT",
      },
      "org-1",
    );
  });
});
