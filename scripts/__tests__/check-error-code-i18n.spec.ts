import { describe, expect, it } from "vitest";
import { auditErrorCodeI18n } from "../check-error-code-i18n.ts";

describe("check-error-code-i18n", () => {
  it("reports 100% parity on the live repository dictionaries", () => {
    const result = auditErrorCodeI18n();
    expect(result.compliant).toBe(true);
    expect(result.total).toBeGreaterThanOrEqual(70);
    expect(result.missingVi).toEqual([]);
    expect(result.missingEn).toEqual([]);
  });

  it("detects missing error keys in either vi or en locale map", () => {
    const result = auditErrorCodeI18n(
      { CODE_A: "CODE_A", CODE_B: "CODE_B" },
      { CODE_A: "Lỗi A" },
      { CODE_B: "Error B" },
    );
    expect(result.compliant).toBe(false);
    expect(result.missingVi).toEqual(["CODE_B"]);
    expect(result.missingEn).toEqual(["CODE_A"]);
  });
});
