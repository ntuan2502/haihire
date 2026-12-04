import { describe, it, expect } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { restoreOrganizationSchema } from "@haihire/shared";
import { DtoPipe } from "../../common/dto-validation.pipe";

describe("restoreOrganizationSchema (DtoPipe)", () => {
  const pipe = DtoPipe(restoreOrganizationSchema);

  it("passes when empty body is sent", async () => {
    const result = await pipe.transform({}, { type: "body" });
    expect(result).toEqual({});
  });

  it("passes with a valid newSlug", async () => {
    const result = await pipe.transform(
      { newSlug: "acme-corp-2" },
      { type: "body" },
    );
    expect(result).toEqual({ newSlug: "acme-corp-2" });
  });

  it("rejects short or invalid newSlug", () => {
    expect(() => pipe.transform({ newSlug: "a" }, { type: "body" })).toThrow(
      BadRequestException,
    );
    expect(() =>
      pipe.transform({ newSlug: "Acme_Corp!" }, { type: "body" }),
    ).toThrow(BadRequestException);
  });
});
