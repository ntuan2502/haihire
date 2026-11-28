import { describe, it, expect } from "vitest";
import {
  buildFormattedSalaryRange,
  formatNumberWithSeparators,
  formatNumericInputWithSeparators,
  formatSalaryRangeDisplay,
  parseFormattedNumber,
} from "../salary";

describe("shared salary & numeric formatting helpers", () => {
  it("formats integer currency inputs with thousand/million comma separators", () => {
    expect(formatNumericInputWithSeparators("")).toBe("");
    expect(formatNumericInputWithSeparators("abc")).toBe("");
    expect(formatNumericInputWithSeparators("0")).toBe("0");
    expect(formatNumericInputWithSeparators("0025")).toBe("25");
    expect(formatNumericInputWithSeparators("2000")).toBe("2,000");
    expect(formatNumericInputWithSeparators("25000000")).toBe("25,000,000");
    expect(formatNumericInputWithSeparators("25,000,000")).toBe("25,000,000");
  });

  it("supports decimal numeric inputs when allowDecimal is true", () => {
    expect(
      formatNumericInputWithSeparators("1500.5", { allowDecimal: true }),
    ).toBe("1,500.5");
    expect(
      formatNumericInputWithSeparators("12000.", { allowDecimal: true }),
    ).toBe("12,000.");
    expect(
      formatNumericInputWithSeparators("0.75", { allowDecimal: true }),
    ).toBe("0.75");
  });

  it("parses formatted numeric strings accurately", () => {
    expect(parseFormattedNumber("35,000,000")).toBe(35000000);
    expect(parseFormattedNumber("1,500.25")).toBe(1500.25);
    expect(parseFormattedNumber("")).toBeNull();
    expect(parseFormattedNumber("  ")).toBeNull();
    expect(parseFormattedNumber("abc")).toBeNull();
  });

  it("formats raw & already-formatted salaryRange strings without corrupting decimals or negotiable text", () => {
    expect(formatSalaryRangeDisplay("VND 25000000 - 45000000 / month")).toBe(
      "VND 25,000,000 - 45,000,000 / month",
    );
    expect(formatSalaryRangeDisplay("USD 2000 - 4000 / month")).toBe(
      "USD 2,000 - 4,000 / month",
    );
    expect(formatSalaryRangeDisplay("USD 2,000 - 4,000 / month")).toBe(
      "USD 2,000 - 4,000 / month",
    );
    expect(formatSalaryRangeDisplay("$2,500.50 / month")).toBe(
      "$2,500.50 / month",
    );
    expect(formatSalaryRangeDisplay("Negotiable")).toBe("Negotiable");
    expect(
      formatSalaryRangeDisplay(null, {
        salaryMin: 30000000,
        salaryMax: 50000000,
        salaryCurrency: "VND",
      }),
    ).toBe("30,000,000 - 50,000,000 VND");
    expect(formatNumberWithSeparators(35000000)).toBe("35,000,000");
  });

  it("builds formatted salary range from wizard state including single bound", () => {
    expect(
      buildFormattedSalaryRange({
        negotiable: true,
        minSalary: "2000",
        maxSalary: "4000",
        currency: "USD",
        salaryPer: "Month",
      }),
    ).toBe("Negotiable");

    expect(
      buildFormattedSalaryRange({
        negotiable: false,
        minSalary: "25000000",
        maxSalary: "45000000",
        currency: "VND",
        salaryPer: "Month",
      }),
    ).toBe("VND 25,000,000 - 45,000,000 / month");

    expect(
      buildFormattedSalaryRange({
        negotiable: false,
        minSalary: "30000000",
        maxSalary: "",
        currency: "VND",
        salaryPer: "Month",
      }),
    ).toBe("VND 30,000,000 / month");
  });
});
