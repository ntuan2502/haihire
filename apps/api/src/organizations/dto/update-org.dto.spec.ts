import { describe, it, expect } from "vitest";
import { BadRequestException } from "@nestjs/common";
import {
  ORG_NAME_MAX_LENGTH,
  ORG_NAME_MIN_LENGTH,
  ORG_SLUG_MAX_LENGTH,
  updateOrganizationSchema,
} from "@haihire/shared";
import { DtoPipe } from "../../common/dto-validation.pipe";

describe("updateOrganizationSchema (DtoPipe)", () => {
  const pipe = DtoPipe(updateOrganizationSchema);

  it("passes with valid partial localization fields", async () => {
    const result = await pipe.transform(
      {
        defaultLanguage: "en",
        timezone: "America/New_York",
        dateFormat: "MM/DD/YYYY",
        timeFormat: "12H",
        nameDisplayOrder: "LAST_FIRST",
        defaultCurrency: "USD",
      },
      { type: "body" },
    );
    expect(result).toMatchObject({
      defaultLanguage: "en",
      timezone: "America/New_York",
    });
  });

  it("passes when only name is sent", async () => {
    const result = await pipe.transform(
      { name: "Acme Corp" },
      { type: "body" },
    );
    expect(result).toEqual({ name: "Acme Corp" });
  });

  it("rejects invalid defaultLanguage", () => {
    expect(() =>
      pipe.transform({ defaultLanguage: "fr" }, { type: "body" }),
    ).toThrow(BadRequestException);
  });

  it("rejects invalid IANA timezone", () => {
    expect(() =>
      pipe.transform({ timezone: "Mars/Olympus" }, { type: "body" }),
    ).toThrow(BadRequestException);
  });

  it("rejects invalid dateFormat, timeFormat, nameDisplayOrder, or defaultCurrency", () => {
    expect(() =>
      pipe.transform({ dateFormat: "YYYY/MM/DD" }, { type: "body" }),
    ).toThrow(BadRequestException);
    expect(() =>
      pipe.transform({ timeFormat: "MILITARY" }, { type: "body" }),
    ).toThrow(BadRequestException);
    expect(() =>
      pipe.transform({ nameDisplayOrder: "MIDDLE_FIRST" }, { type: "body" }),
    ).toThrow(BadRequestException);
    expect(() =>
      pipe.transform({ defaultCurrency: "BTC" }, { type: "body" }),
    ).toThrow(BadRequestException);
  });

  it("rejects organization name shorter than ORG_NAME_MIN_LENGTH or longer than ORG_NAME_MAX_LENGTH", () => {
    expect(() =>
      pipe.transform(
        { name: "a".repeat(Math.max(1, ORG_NAME_MIN_LENGTH - 1)) },
        { type: "body" },
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      pipe.transform(
        { name: "a".repeat(ORG_NAME_MAX_LENGTH + 1) },
        { type: "body" },
      ),
    ).toThrow(BadRequestException);
  });

  it("rejects invalid or over-length organization slug", () => {
    expect(() =>
      pipe.transform({ slug: "Invalid Slug!" }, { type: "body" }),
    ).toThrow(BadRequestException);
    expect(() =>
      pipe.transform(
        { slug: "a".repeat(ORG_SLUG_MAX_LENGTH + 1) },
        { type: "body" },
      ),
    ).toThrow(BadRequestException);
  });
});
