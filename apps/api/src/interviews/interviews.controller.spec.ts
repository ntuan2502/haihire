import "reflect-metadata";
import { describe, expect, it, vi } from "vitest";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { BadRequestException, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  INTERVIEW_FEEDBACK_MAX_LENGTH,
  resendInterviewInvitationSchema,
  Role,
  submitScorecardSchema,
} from "@haihire/shared";
import { InterviewsController } from "./interviews.controller";
import type { InterviewsService } from "./interviews.service";
import { ActivitiesController } from "../activities/activities.controller";
import { EmailController } from "../email/email.controller";
import { ActiveTenantGuard } from "../common/guards/active-tenant.guard";
import { RolesGuard } from "../auth/roles.guard";
import { DtoPipe } from "../common/dto-validation.pipe";

describe("Tenant read authorization regressions", () => {
  it.each([InterviewsController, ActivitiesController])(
    "%s requires an active organization before reading data",
    (controller) => {
      const guards = Reflect.getMetadata(GUARDS_METADATA, controller);
      expect(guards).toContain(ActiveTenantGuard);
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({ user: { organizationId: null } }),
        }),
      } as unknown as ExecutionContext;
      expect(() => new ActiveTenantGuard().canActivate(context)).toThrow();
    },
  );

  it.each([
    [EmailController, "getLogs", Role.INTERVIEWER],
    [EmailController, "getTemplates", Role.INTERVIEWER],
    [EmailController, "getSettings", Role.INTERVIEWER],
    [EmailController, "getVariables", Role.INTERVIEWER],
  ] as const)(
    "%s.%s rejects a role without read permission",
    (controller, method, role) => {
      const handler = Object.getOwnPropertyDescriptor(
        controller.prototype,
        method,
      )?.value;
      const guards = [
        ...(Reflect.getMetadata(GUARDS_METADATA, controller) ?? []),
        ...(Reflect.getMetadata(GUARDS_METADATA, handler) ?? []),
      ];
      expect(guards).toContain(RolesGuard);
      const context = {
        getClass: () => controller,
        getHandler: () => handler,
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: "reader", role } }),
        }),
      } as unknown as ExecutionContext;
      expect(() =>
        new RolesGuard(new Reflector()).canActivate(context),
      ).toThrow();
    },
  );
});

describe("Scorecard endpoint field isolation", () => {
  const validScorecard = { overallRating: 4, recommendation: "YES" as const };

  it("rejects non-whitelisted scheduling fields under strict schema", () => {
    expect(() =>
      DtoPipe(submitScorecardSchema).transform(
        {
          scorecard: validScorecard,
          date: "2030-01-01",
          interviewer: "attacker",
          notes: "changed",
        },
        { type: "body" },
      ),
    ).toThrow(BadRequestException);
  });

  it("forwards only the scorecard when valid payload is submitted", async () => {
    const dto = (await DtoPipe(submitScorecardSchema).transform(
      {
        scorecard: validScorecard,
      },
      { type: "body" },
    )) as { scorecard: typeof validScorecard };
    expect(dto).toEqual({ scorecard: validScorecard });
    const update = vi.fn();
    const controller = new InterviewsController({
      update,
    } as unknown as InterviewsService);
    controller.submitScorecard("interview-1", dto, {
      user: { organizationId: "org-1" },
    });
    expect(update).toHaveBeenCalledWith(
      "interview-1",
      { scorecard: validScorecard },
      "org-1",
    );
  });

  it("rejects requests without a scorecard", () => {
    expect(() =>
      DtoPipe(submitScorecardSchema).transform(
        { date: "2030-01-01" },
        { type: "body" },
      ),
    ).toThrow(BadRequestException);
  });

  it("BUG-21: rejects out-of-range scorecard scores (< 1 or > 5) and invalid recommendation enums", async () => {
    expect(() =>
      DtoPipe(submitScorecardSchema).transform(
        { scorecard: { overallRating: 6, recommendation: "YES" } },
        { type: "body" },
      ),
    ).toThrow(BadRequestException);

    expect(() =>
      DtoPipe(submitScorecardSchema).transform(
        { scorecard: { overallRating: 3, recommendation: "STRONG_NO_FAKE" } },
        { type: "body" },
      ),
    ).toThrow(BadRequestException);

    expect(() =>
      DtoPipe(submitScorecardSchema).transform(
        { scorecard: "{invalid-json" },
        { type: "body" },
      ),
    ).toThrow(BadRequestException);

    expect(() =>
      DtoPipe(submitScorecardSchema).transform(
        {
          scorecard: {
            ...validScorecard,
            feedback: "x".repeat(INTERVIEW_FEEDBACK_MAX_LENGTH + 1),
          },
        },
        { type: "body" },
      ),
    ).toThrow(BadRequestException);

    const valid = await DtoPipe(submitScorecardSchema).transform(
      { scorecard: { overallRating: 2, recommendation: "STRONG_NO" } },
      { type: "body" },
    );
    expect(valid).toEqual({
      scorecard: { overallRating: 2, recommendation: "STRONG_NO" },
    });
  });

  it("BUG-27: submitScorecard forwards acting user details for activity attribution", async () => {
    const update = vi.fn();
    const controller = new InterviewsController({
      update,
    } as unknown as InterviewsService);
    const dto = (await DtoPipe(submitScorecardSchema).transform(
      { scorecard: { overallRating: 5, recommendation: "STRONG_YES" } },
      { type: "body" },
    )) as {
      scorecard: { overallRating: number; recommendation: "STRONG_YES" };
    };

    controller.submitScorecard("interview-1", dto, {
      user: {
        id: "user-admin",
        name: "Admin Reviewer",
        role: "ADMIN",
        organizationId: "org-1",
      },
    } as never);

    expect(update).toHaveBeenCalledWith(
      "interview-1",
      { scorecard: { overallRating: 5, recommendation: "STRONG_YES" } },
      "org-1",
      { id: "user-admin", name: "Admin Reviewer", role: "ADMIN" },
    );
  });

  it("resendInvitation validates strict body with DtoPipe and delegates to interviewsService.resendInvitation", async () => {
    expect(() =>
      DtoPipe(resendInterviewInvitationSchema).transform(
        { templateId: "tpl-1", unexpected: true },
        { type: "body" },
      ),
    ).toThrow(BadRequestException);

    const dto = (await DtoPipe(resendInterviewInvitationSchema).transform(
      { templateId: "tpl-1" },
      { type: "body" },
    )) as { templateId?: string };
    const resendInvitation = vi.fn().mockResolvedValueOnce({
      success: true,
      interviewId: "interview-1",
      templateId: "tpl-1",
    });
    const controller = new InterviewsController({
      resendInvitation,
    } as unknown as InterviewsService);

    const res = await controller.resendInvitation("interview-1", dto, {
      user: {
        id: "user-hr",
        name: "HR Lead",
        role: "RECRUITER",
        organizationId: "org-1",
      },
    } as never);

    expect(resendInvitation).toHaveBeenCalledWith(
      "interview-1",
      { templateId: "tpl-1" },
      "org-1",
      { id: "user-hr", name: "HR Lead", role: "RECRUITER" },
    );
    expect(res).toEqual({
      success: true,
      interviewId: "interview-1",
      templateId: "tpl-1",
    });
  });

  it("scopes listPaginated and findOne to interviewerUserId when caller holds interview:view_own without interview:view", async () => {
    const listPaginated = vi.fn().mockResolvedValue({ data: [], total: 0 });
    const findOne = vi.fn().mockResolvedValue({ id: "intv-1" });
    const controller = new InterviewsController({
      listPaginated,
      findOne,
    } as unknown as InterviewsService);

    const interviewerUser = {
      id: "intv-user-1",
      role: Role.INTERVIEWER,
      organizationId: "org-1",
    };

    await controller.listPaginated({ user: interviewerUser }, { page: 1 });
    expect(listPaginated).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantOrgId: "org-1",
        interviewerUserId: "intv-user-1",
      }),
    );

    await controller.findOne("intv-1", { user: interviewerUser });
    expect(findOne).toHaveBeenCalledWith("intv-1", "org-1", "intv-user-1");

    const recruiterUser = {
      id: "recruiter-1",
      role: Role.RECRUITER,
      organizationId: "org-1",
    };
    await controller.findOne("intv-1", { user: recruiterUser });
    expect(findOne).toHaveBeenLastCalledWith("intv-1", "org-1");

    await controller.listPaginated(
      { user: recruiterUser },
      { page: 1, mine: true },
    );
    expect(listPaginated).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tenantOrgId: "org-1",
        interviewerUserId: "recruiter-1",
      }),
    );
  });
});
