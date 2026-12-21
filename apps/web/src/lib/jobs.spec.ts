import { describe, it, expect, beforeAll } from "vitest";
import { vi } from "@/i18n/locales/vi";
import { en } from "@/i18n/locales/en";
import {
  setLocaleDictionary,
  translateFromDictionary,
  type TranslationKey,
} from "@/i18n";
import {
  formatJobDescriptionPreview,
  formatLocalizedSalary,
  getSalaryPeriodOptions,
} from "./jobs";

describe("lib/jobs table-driven salary localization", () => {
  beforeAll(() => {
    setLocaleDictionary("vi", vi);
    setLocaleDictionary("en", en);
  });

  const tVi = (key: string, params?: Record<string, string | number>) =>
    translateFromDictionary("vi", key as TranslationKey, params);
  const tEn = (key: string, params?: Record<string, string | number>) =>
    translateFromDictionary("en", key as TranslationKey, params);

  it("returns canonical SalaryPeriod options with localized labels", () => {
    expect(getSalaryPeriodOptions(tVi)).toEqual([
      { value: "YEAR", label: "Năm" },
      { value: "MONTH", label: "Tháng" },
      { value: "HOUR", label: "Giờ" },
    ]);
    expect(getSalaryPeriodOptions(tEn)).toEqual([
      { value: "YEAR", label: "Year" },
      { value: "MONTH", label: "Month" },
      { value: "HOUR", label: "Hour" },
    ]);
  });

  it("localizes structured range, single-bound, equal-bounds, and negotiable salaries in VI & EN using runtime i18n interpolation", () => {
    const rangeJob = {
      salaryRange: "VND 35,000,000 - 55,000,000 / month",
      salaryMin: 35000000,
      salaryMax: 55000000,
      salaryCurrency: "VND",
      salaryPeriod: "MONTH" as const,
      salaryNegotiable: false,
    };
    expect(formatLocalizedSalary(rangeJob, tVi)).toBe(
      "VND 35,000,000 - 55,000,000 / tháng",
    );
    expect(formatLocalizedSalary(rangeJob, tEn)).toBe(
      "VND 35,000,000 - 55,000,000 / month",
    );

    const singleBoundJob = {
      salaryMin: 35000000,
      salaryMax: null,
      salaryCurrency: "VND",
      salaryPeriod: "MONTH" as const,
      salaryNegotiable: false,
    };
    expect(formatLocalizedSalary(singleBoundJob, tVi)).toBe(
      "VND 35,000,000 / tháng",
    );
    expect(formatLocalizedSalary(singleBoundJob, tEn)).toBe(
      "VND 35,000,000 / month",
    );

    const equalBoundsJob = {
      salaryMin: 35000000,
      salaryMax: 35000000,
      salaryCurrency: "VND",
      salaryPeriod: "YEAR" as const,
      salaryNegotiable: false,
    };
    expect(formatLocalizedSalary(equalBoundsJob, tVi)).toBe(
      "VND 35,000,000 / năm",
    );

    const negotiableJob = {
      salaryRange: "Negotiable",
      salaryNegotiable: true,
    };
    expect(formatLocalizedSalary(negotiableJob, tVi)).toBe("Thỏa thuận");
    expect(formatLocalizedSalary(negotiableJob, tEn)).toBe("Negotiable");
  });

  it("localizes legacy English salaryRange rows without structured period columns", () => {
    expect(
      formatLocalizedSalary(
        { salaryRange: "35,000,000 - 55,000,000 VND / month" },
        tVi,
      ),
    ).toBe("VND 35,000,000 - 55,000,000 / tháng");
    expect(formatLocalizedSalary({ salaryRange: "Negotiable" }, tVi)).toBe(
      "Thỏa thuận",
    );
  });

  it("formats HTML job description previews with clean colon separation after headings", () => {
    expect(
      formatJobDescriptionPreview(
        "<h2>About the Role</h2><p>Build scalable ATS workflows.</p>",
      ),
    ).toBe("About the Role: Build scalable ATS workflows.");
    expect(
      formatJobDescriptionPreview(
        "<h3>Requirements:</h3><ul><li>TypeScript</li><li>React</li></ul>",
      ),
    ).toBe("Requirements: TypeScript React");
    expect(formatJobDescriptionPreview("<h2>Standalone Heading</h2>")).toBe(
      "Standalone Heading",
    );
    expect(formatJobDescriptionPreview("")).toBe("");
  });
});
