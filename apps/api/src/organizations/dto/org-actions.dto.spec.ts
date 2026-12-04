import { describe, it, expect } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { validate } from "class-validator";
import { plainToInstance } from "class-transformer";
import {
  createInviteLinkSchema,
  updateMemberRoleSchema,
} from "@haihire/shared";
import { DtoPipe } from "../../common/dto-validation.pipe";
import { SwitchOrgDto } from "./org-actions.dto";

describe("Organizations Extended DTO Specs", () => {
  // -------------------------------------------------------------
  // 1. SwitchOrgDto Tests (5 cases)
  // -------------------------------------------------------------
  describe("SwitchOrgDto", () => {
    it("should pass for valid organizationId string", async () => {
      const dto = plainToInstance(SwitchOrgDto, {
        organizationId: "org-uuid-123",
      });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it("should fail when organizationId is omitted", async () => {
      const dto = plainToInstance(SwitchOrgDto, {});
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].constraints?.isNotEmpty).toBe(
        "Organization ID is required",
      );
    });

    it("should fail when organizationId is an empty string", async () => {
      const dto = plainToInstance(SwitchOrgDto, { organizationId: "" });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].constraints?.isNotEmpty).toBe(
        "Organization ID is required",
      );
    });

    it("should fail when organizationId is a non-string type (number)", async () => {
      const dto = plainToInstance(SwitchOrgDto, { organizationId: 12345 });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].constraints?.isString).toBeDefined();
    });

    it("should fail when organizationId is a nested object", async () => {
      const dto = plainToInstance(SwitchOrgDto, {
        organizationId: { nested: "object" },
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].constraints?.isString).toBeDefined();
    });
  });

  // -------------------------------------------------------------
  // 2. updateMemberRoleSchema Tests (10 cases)
  // -------------------------------------------------------------
  describe("updateMemberRoleSchema (DtoPipe)", () => {
    const pipe = DtoPipe(updateMemberRoleSchema);

    it("should pass when role is ADMIN", () => {
      expect(pipe.transform({ role: "ADMIN" }, { type: "body" })).toEqual({
        role: "ADMIN",
      });
    });

    it("should pass when role is MEMBER", () => {
      expect(pipe.transform({ role: "MEMBER" }, { type: "body" })).toEqual({
        role: "MEMBER",
      });
    });

    it("should pass when role is RECRUITER", () => {
      expect(pipe.transform({ role: "RECRUITER" }, { type: "body" })).toEqual({
        role: "RECRUITER",
      });
    });

    it("should pass when role is HIRING_MANAGER", () => {
      expect(
        pipe.transform({ role: "HIRING_MANAGER" }, { type: "body" }),
      ).toEqual({
        role: "HIRING_MANAGER",
      });
    });

    it("should pass when role is INTERVIEWER", () => {
      expect(pipe.transform({ role: "INTERVIEWER" }, { type: "body" })).toEqual(
        {
          role: "INTERVIEWER",
        },
      );
    });

    it("should fail when role is omitted", () => {
      expect(() => pipe.transform({}, { type: "body" })).toThrow(
        BadRequestException,
      );
    });

    it("should fail when role is an invalid string enum", () => {
      expect(() =>
        pipe.transform({ role: "SUPERUSER" }, { type: "body" }),
      ).toThrow(BadRequestException);
    });

    it("should fail when role is SUPERADMIN", () => {
      expect(() =>
        pipe.transform({ role: "SUPERADMIN" }, { type: "body" }),
      ).toThrow(BadRequestException);
    });

    it("should fail when role contains XSS payload", () => {
      expect(() =>
        pipe.transform(
          { role: "<script>alert('xss')</script>" },
          { type: "body" },
        ),
      ).toThrow(BadRequestException);
    });

    it("should fail when role is a non-string type", () => {
      expect(() => pipe.transform({ role: 1 }, { type: "body" })).toThrow(
        BadRequestException,
      );
    });
  });

  // -------------------------------------------------------------
  // 3. createInviteLinkSchema Tests (10 cases)
  // -------------------------------------------------------------
  describe("createInviteLinkSchema (DtoPipe)", () => {
    const pipe = DtoPipe(createInviteLinkSchema);

    it("should pass with all optional fields valid strings", () => {
      expect(
        pipe.transform(
          {
            role: "MEMBER",
            email: "USER@Example.COM ",
            expiresIn: "7d",
            maxUses: "10",
          },
          { type: "body" },
        ),
      ).toEqual({
        role: "MEMBER",
        email: "user@example.com",
        expiresIn: "7d",
        maxUses: "10",
      });
    });

    it("should pass when all optional fields are omitted", () => {
      expect(pipe.transform({}, { type: "body" })).toEqual({});
    });

    it("should reject empty or whitespace-only email instead of coercing to undefined", () => {
      expect(() =>
        pipe.transform({ role: "ADMIN", email: "" }, { type: "body" }),
      ).toThrow(BadRequestException);
      expect(() =>
        pipe.transform({ role: "ADMIN", email: "   " }, { type: "body" }),
      ).toThrow(BadRequestException);
    });

    it("should pass for all valid system roles", () => {
      for (const role of [
        "ADMIN",
        "RECRUITER",
        "HIRING_MANAGER",
        "INTERVIEWER",
        "MEMBER",
      ]) {
        expect(pipe.transform({ role }, { type: "body" })).toEqual({ role });
      }
    });

    it("should trim and uppercase role input", () => {
      expect(pipe.transform({ role: "  Member  " }, { type: "body" })).toEqual({
        role: "MEMBER",
      });
    });

    it("should fail when role is an invalid enum", () => {
      expect(() =>
        pipe.transform({ role: "SUPERUSER" }, { type: "body" }),
      ).toThrow(BadRequestException);
    });

    it("should fail when role is a non-string type", () => {
      expect(() => pipe.transform({ role: 123 }, { type: "body" })).toThrow(
        BadRequestException,
      );
    });

    it("should fail when email is invalid", () => {
      expect(() =>
        pipe.transform({ email: "not-an-email" }, { type: "body" }),
      ).toThrow(BadRequestException);
    });

    it("should fail when expiresIn is non-string", () => {
      expect(() =>
        pipe.transform({ expiresIn: true }, { type: "body" }),
      ).toThrow(BadRequestException);
    });

    it("should fail when maxUses is non-string", () => {
      expect(() =>
        pipe.transform({ maxUses: { val: 5 } }, { type: "body" }),
      ).toThrow(BadRequestException);
    });

    it("should reject unrecognized fields on createInviteLinkSchema", () => {
      expect(() =>
        pipe.transform(
          { emial: "hr@acme.io", role: "MEMBER" },
          { type: "body" },
        ),
      ).toThrow(BadRequestException);
    });
  });
});
