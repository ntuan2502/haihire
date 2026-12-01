import { describe, it, expect } from "vitest";
import { validate } from "class-validator";
import { plainToInstance } from "class-transformer";
import { RestoreOrganizationDto } from "./restore-organization.dto";

describe("RestoreOrganizationDto", () => {
  it("passes when empty body is sent", async () => {
    const dto = plainToInstance(RestoreOrganizationDto, {});
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it("passes with a valid newSlug", async () => {
    const dto = plainToInstance(RestoreOrganizationDto, {
      newSlug: "acme-corp-2",
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it("rejects short or invalid newSlug", async () => {
    const shortDto = plainToInstance(RestoreOrganizationDto, { newSlug: "a" });
    const badCharsDto = plainToInstance(RestoreOrganizationDto, {
      newSlug: "Acme_Corp!",
    });
    expect(await validate(shortDto)).not.toHaveLength(0);
    expect(await validate(badCharsDto)).not.toHaveLength(0);
  });
});
