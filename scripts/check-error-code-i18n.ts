import { APP_ERROR_CODES } from "../packages/shared/src/errors";
import { vi } from "../apps/web/src/i18n/locales/vi";
import { en } from "../apps/web/src/i18n/locales/en";

export interface ErrorCodeI18nAuditResult {
  total: number;
  missingVi: string[];
  missingEn: string[];
  compliant: boolean;
}

function hasNonBlankOwnString(
  obj: Record<string, unknown>,
  key: string,
): boolean {
  return (
    Object.prototype.hasOwnProperty.call(obj, key) &&
    typeof obj[key] === "string" &&
    (obj[key] as string).trim().length > 0
  );
}

export function auditErrorCodeI18n(
  errorCodes: Record<string, unknown> = APP_ERROR_CODES,
  viErrors: Record<string, unknown> = vi.errors,
  enErrors: Record<string, unknown> = en.errors,
): ErrorCodeI18nAuditResult {
  const codes = Object.keys(errorCodes);
  const missingVi: string[] = [];
  const missingEn: string[] = [];

  for (const code of codes) {
    if (!hasNonBlankOwnString(viErrors, code)) {
      missingVi.push(code);
    }
    if (!hasNonBlankOwnString(enErrors, code)) {
      missingEn.push(code);
    }
  }

  return {
    total: codes.length,
    missingVi,
    missingEn,
    compliant: missingVi.length === 0 && missingEn.length === 0,
  };
}

if (
  process.argv[1] &&
  process.argv[1]
    .replace(/\\/g, "/")
    .endsWith("scripts/check-error-code-i18n.ts")
) {
  const result = auditErrorCodeI18n();

  console.log("=================================================");
  console.log(`Auditing ${result.total} Error Codes in Shared Contract:`);
  console.log("=================================================");

  if (result.missingVi.length > 0) {
    console.error(
      `[FAIL] Missing in vi.ts (${result.missingVi.length}):`,
      result.missingVi,
    );
  } else {
    console.log(
      `[PASS] 100% error codes present in vi.ts (${result.total}/${result.total})`,
    );
  }

  if (result.missingEn.length > 0) {
    console.error(
      `[FAIL] Missing in en.ts (${result.missingEn.length}):`,
      result.missingEn,
    );
  } else {
    console.log(
      `[PASS] 100% error codes present in en.ts (${result.total}/${result.total})`,
    );
  }

  if (!result.compliant) {
    process.exit(1);
  }
  console.log("\n[SUCCESS] Error code i18n coverage check passed!");
}
