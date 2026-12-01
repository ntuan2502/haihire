import { describe, it, expect } from "vitest";
import {
  buildFormattedSalaryRange,
  convertFormattedNumericInputSeparator,
  formatNumberWithSeparators,
  formatNumericInputWithSeparators,
  formatSalaryDescriptor,
  formatSalaryRangeDisplay,
  getLocaleDecimalSeparator,
  normalizeSalaryPeriod,
  parseFormattedNumber,
  parseSalaryDescriptor,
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
    ).toBe("VND 30,000,000 - 50,000,000");
    expect(formatNumberWithSeparators(35000000)).toBe("35,000,000");
  });

  it("builds formatted salary range from wizard state including single bound and equal bounds", () => {
    expect(
      buildFormattedSalaryRange({
        negotiable: true,
        minSalary: "2000",
        maxSalary: "4000",
        currency: "USD",
        salaryPer: "MONTH",
      }),
    ).toBe("Negotiable");

    expect(
      buildFormattedSalaryRange({
        negotiable: false,
        minSalary: "25000000",
        maxSalary: "45000000",
        currency: "VND",
        salaryPer: "MONTH",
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

    expect(
      buildFormattedSalaryRange({
        negotiable: false,
        minSalary: "35,000,000",
        maxSalary: "35,000,000",
        currency: "VND",
        salaryPer: "MONTH",
      }),
    ).toBe("VND 35,000,000 / month");
  });

  it("normalizes canonical and legacy period tokens", () => {
    expect(normalizeSalaryPeriod("MONTH")).toBe("MONTH");
    expect(normalizeSalaryPeriod("Month")).toBe("MONTH");
    expect(normalizeSalaryPeriod("tháng")).toBe("MONTH");
    expect(normalizeSalaryPeriod("year")).toBe("YEAR");
    expect(normalizeSalaryPeriod("năm")).toBe("YEAR");
    expect(normalizeSalaryPeriod("hour")).toBe("HOUR");
    expect(normalizeSalaryPeriod("giờ")).toBe("HOUR");
    expect(normalizeSalaryPeriod("unknown")).toBeNull();
    expect(normalizeSalaryPeriod("")).toBeNull();
  });

  it("parses structured fields and legacy strings into canonical SalaryDescriptors", () => {
    expect(
      parseSalaryDescriptor({
        salaryNegotiable: true,
        salaryMin: 1000,
        salaryRange: "USD 1,000 / month",
      }),
    ).toEqual({ kind: "negotiable" });

    expect(
      parseSalaryDescriptor({
        salaryMin: 35000000,
        salaryMax: null,
        salaryCurrency: "VND",
        salaryPeriod: "MONTH",
        salaryNegotiable: false,
      }),
    ).toEqual({
      kind: "range",
      min: 35000000,
      max: null,
      currency: "VND",
      period: "MONTH",
    });

    expect(parseSalaryDescriptor("Thỏa thuận")).toEqual({ kind: "negotiable" });
    expect(parseSalaryDescriptor("Negotiable")).toEqual({ kind: "negotiable" });
    expect(parseSalaryDescriptor("$2,500.50 / month")).toEqual({
      kind: "range",
      min: 2500.5,
      max: null,
      currency: "USD",
      period: "MONTH",
    });
    expect(parseSalaryDescriptor("Competitive base 40000000 + bonus")).toEqual({
      kind: "custom",
      text: "Competitive base 40,000,000 + bonus",
    });
    expect(parseSalaryDescriptor("USD 2,000 / month + 500 bonus")).toEqual({
      kind: "custom",
      text: "USD 2,000 / month + 500 bonus",
    });
  });

  it("preserves optional negative sign in formatNumericInputWithSeparators when allowNegative is enabled", () => {
    expect(
      formatNumericInputWithSeparators("-1.5", {
        allowDecimal: true,
        allowNegative: true,
      }),
    ).toBe("-1.5");
    expect(
      formatNumericInputWithSeparators("-12345.67", {
        allowDecimal: true,
        allowNegative: true,
      }),
    ).toBe("-12,345.67");
    expect(
      formatNumericInputWithSeparators("-", {
        allowDecimal: true,
        allowNegative: true,
      }),
    ).toBe("-");
    expect(
      formatNumericInputWithSeparators("-1234", {
        allowDecimal: true,
        allowNegative: false,
      }),
    ).toBe("1,234");
  });

  it("supports locale decimal-comma formatting and scientific exponent notation", () => {
    expect(getLocaleDecimalSeparator("vi")).toBe(",");
    expect(getLocaleDecimalSeparator("en")).toBe(".");

    expect(
      formatNumericInputWithSeparators("1,5", {
        allowDecimal: true,
        allowNegative: true,
        decimalSeparator: ",",
      }),
    ).toBe("1,5");
    expect(
      formatNumericInputWithSeparators("1000,5", {
        allowDecimal: true,
        decimalSeparator: ",",
      }),
    ).toBe("1.000,5");
    expect(
      formatNumericInputWithSeparators("-12345,67", {
        allowDecimal: true,
        allowNegative: true,
        decimalSeparator: ",",
      }),
    ).toBe("-12.345,67");
    expect(
      formatNumericInputWithSeparators("1,000,000", {
        allowDecimal: true,
        decimalSeparator: ",",
      }),
    ).toBe("1.000.000");
    expect(
      formatNumericInputWithSeparators("1,000.5", {
        allowDecimal: true,
        decimalSeparator: ",",
      }),
    ).toBe("1.000,5");

    expect(
      formatNumericInputWithSeparators("1e3", {
        allowDecimal: true,
        allowNegative: true,
        allowExponent: true,
      }),
    ).toBe("1e3");
    expect(
      formatNumericInputWithSeparators("-1.5e-2", {
        allowDecimal: true,
        allowNegative: true,
        allowExponent: true,
      }),
    ).toBe("-1.5e-2");
    expect(
      formatNumericInputWithSeparators("1,5e3", {
        allowDecimal: true,
        allowNegative: true,
        allowExponent: true,
        decimalSeparator: ",",
      }),
    ).toBe("1,5e3");
    expect(
      formatNumericInputWithSeparators("1e", {
        allowDecimal: true,
        allowExponent: true,
      }),
    ).toBe("1e");
    expect(
      formatNumericInputWithSeparators("hello", {
        allowDecimal: true,
        allowExponent: true,
      }),
    ).toBe("");

    expect(parseFormattedNumber("1,5", { decimalSeparator: "," })).toBe(1.5);
    expect(parseFormattedNumber("1.234,56", { decimalSeparator: "," })).toBe(
      1234.56,
    );
    expect(parseFormattedNumber("1,5e3", { decimalSeparator: "," })).toBe(1500);
    expect(parseFormattedNumber("1e3")).toBe(1000);
    expect(parseFormattedNumber("1,234.56")).toBe(1234.56);
    expect(parseFormattedNumber("1e")).toBeNull();
    expect(parseFormattedNumber("1e309")).toBeNull();

    // Locale separator conversion preserves exact numeric value and full fractional precision
    expect(convertFormattedNumericInputSeparator("5.5", ".", ",")).toBe("5,5");
    expect(convertFormattedNumericInputSeparator("1,000.5", ".", ",")).toBe(
      "1.000,5",
    );
    expect(convertFormattedNumericInputSeparator("35,000,000", ".", ",")).toBe(
      "35.000.000",
    );
    expect(convertFormattedNumericInputSeparator("1.5e-2", ".", ",")).toBe(
      "1,5e-2",
    );
    expect(convertFormattedNumericInputSeparator("1.", ".", ",")).toBe("1,");
    expect(convertFormattedNumericInputSeparator("1e", ".", ",")).toBe("1e");
    expect(convertFormattedNumericInputSeparator("-0.0000001", ".", ",")).toBe(
      "-0,0000001",
    );

    expect(convertFormattedNumericInputSeparator("5,5", ",", ".")).toBe("5.5");
    expect(convertFormattedNumericInputSeparator("1.000,5", ",", ".")).toBe(
      "1,000.5",
    );
    expect(convertFormattedNumericInputSeparator("35.000.000", ",", ".")).toBe(
      "35,000,000",
    );
    expect(convertFormattedNumericInputSeparator("1,5e3", ",", ".")).toBe(
      "1.5e3",
    );

    for (const sample of ["5.5", "1,000.5", "-12,345.6789", "1.5e-2"]) {
      const converted = convertFormattedNumericInputSeparator(sample, ".", ",");
      expect(parseFormattedNumber(converted, { decimalSeparator: "," })).toBe(
        parseFormattedNumber(sample, { decimalSeparator: "." }),
      );
    }
  });

  it("formats SalaryDescriptor for any locale table including reordered word-order templates", () => {
    const descriptor = parseSalaryDescriptor({
      salaryMin: 35000000,
      salaryMax: 55000000,
      salaryCurrency: "VND",
      salaryPeriod: "MONTH",
    });

    expect(
      formatSalaryDescriptor(descriptor, {
        negotiable: "Thỏa thuận",
        periods: { YEAR: "/ năm", MONTH: "/ tháng", HOUR: "/ giờ" },
        withPeriod: "{amount} {period}",
      }),
    ).toBe("VND 35,000,000 - 55,000,000 / tháng");

    expect(
      formatSalaryDescriptor(descriptor, {
        negotiable: "応相談",
        periods: { YEAR: "年給", MONTH: "月給", HOUR: "時給" },
        withPeriod: "{period} {amount}",
      }),
    ).toBe("月給 VND 35,000,000 - 55,000,000");

    expect(
      formatSalaryDescriptor(
        {
          kind: "range",
          min: null,
          max: 45000000,
          currency: "VND",
          period: "MONTH",
        },
        {
          negotiable: "Thỏa thuận",
          periods: { YEAR: "/ năm", MONTH: "/ tháng", HOUR: "/ giờ" },
          withPeriod: "{amount} {period}",
        },
      ),
    ).toBe("VND 45,000,000 / tháng");
  });
});
