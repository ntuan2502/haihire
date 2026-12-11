#!/usr/bin/env tsx
import * as fs from "node:fs";
import * as path from "node:path";

export interface TypographyViolation {
  file: string;
  line: number;
  rule:
    | "arbitrary-font-size"
    | "control-font-override"
    | "select-trigger-font-override";
  detail: string;
}

export interface TypographyCheckOptions {
  rootDir?: string;
  readFile?: (filePath: string) => string;
  files?: string[];
}

export interface TypographyCheckResult {
  passed: boolean;
  checkedFiles: number;
  violations: TypographyViolation[];
}

const ARBITRARY_FONT_SIZE_RE = /\btext-\[\d+(?:\.\d+)?(?:px|rem)\]/g;
const FONT_SIZE_TOKEN_RE =
  /(?:^|[\s"'`])((?:(?:sm|md|lg|xl|2xl):)?text-(?:xs|sm|base|lg|xl|[2-9]xl|\[\d+(?:\.\d+)?(?:px|rem)\]))(?=$|[\s"'`])/;

const ALLOWLISTED_MONOGRAM_FILES = new Set([
  "apps/web/src/components/shared/organization-logo.tsx",
  "apps/web/src/components/shared/user-avatar.tsx",
]);

function collectTsxFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectTsxFiles(fullPath, out);
    } else if (
      entry.name.endsWith(".tsx") &&
      !entry.name.endsWith(".spec.tsx") &&
      !entry.name.endsWith(".test.tsx")
    ) {
      out.push(fullPath);
    }
  }
  return out;
}

function findClosingBrace(source: string, openIdx: number): number {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;

  for (let i = openIdx; i < source.length; i++) {
    const ch = source[i];
    const prev = source[i - 1];
    if (inSingle) {
      if (ch === "'" && prev !== "\\") inSingle = false;
    } else if (inDouble) {
      if (ch === '"' && prev !== "\\") inDouble = false;
    } else if (inBacktick) {
      if (ch === "`" && prev !== "\\") inBacktick = false;
    } else {
      if (ch === "'") inSingle = true;
      else if (ch === '"') inDouble = true;
      else if (ch === "`") inBacktick = true;
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) return i;
      }
    }
  }
  return -1;
}

function findJsxOpeningTagEnd(
  source: string,
  tagStart: number,
  tagNameLen: number,
): number {
  let i = tagStart + 1 + tagNameLen;

  // Skip optional TypeScript generic argument list on JSX element (e.g., <CustomSelect<Role>>).
  if (source[i] === "<") {
    let angleDepth = 0;
    for (; i < source.length; i++) {
      if (source[i] === "<") angleDepth++;
      else if (source[i] === ">") {
        angleDepth--;
        if (angleDepth === 0) {
          i++;
          break;
        }
      }
    }
  }

  let braceDepth = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;

  for (; i < source.length; i++) {
    const ch = source[i];
    const prev = source[i - 1];
    if (inSingle) {
      if (ch === "'" && prev !== "\\") inSingle = false;
    } else if (inDouble) {
      if (ch === '"' && prev !== "\\") inDouble = false;
    } else if (inBacktick) {
      if (ch === "`" && prev !== "\\") inBacktick = false;
    } else {
      if (ch === "'") inSingle = true;
      else if (ch === '"') inDouble = true;
      else if (ch === "`") inBacktick = true;
      else if (ch === "{") braceDepth++;
      else if (ch === "}" && braceDepth > 0) braceDepth--;
      else if (ch === ">" && braceDepth === 0) return i;
    }
  }
  return -1;
}

function getLineNumber(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

function checkControlAttributeOverrides(
  source: string,
  relPath: string,
  tagNames: readonly string[],
  attrName: "className" | "triggerClassName",
  rule: "control-font-override" | "select-trigger-font-override",
  violations: TypographyViolation[],
): void {
  const tagRe = new RegExp(`<(${tagNames.join("|")})(?=[\\s<>/])`, "g");
  let match: RegExpExecArray | null;

  while ((match = tagRe.exec(source)) !== null) {
    const tagName = match[1];
    const tagEnd = findJsxOpeningTagEnd(source, match.index, tagName.length);
    if (tagEnd === -1) continue;

    const tagSlice = source.slice(match.index, tagEnd + 1);
    const attrRe = new RegExp(`\\b${attrName}\\s*=\\s*`);
    const attrMatch = attrRe.exec(tagSlice);
    if (!attrMatch) continue;

    const valStart = attrMatch.index + attrMatch[0].length;
    let valEnd = -1;
    if (tagSlice[valStart] === '"') {
      valEnd = tagSlice.indexOf('"', valStart + 1) + 1;
    } else if (tagSlice[valStart] === "{") {
      const closeBrace = findClosingBrace(tagSlice, valStart);
      if (closeBrace !== -1) valEnd = closeBrace + 1;
    }
    if (valEnd <= valStart) continue;

    const attrValue = tagSlice.slice(valStart, valEnd);
    const fontMatch = FONT_SIZE_TOKEN_RE.exec(attrValue);
    if (fontMatch) {
      violations.push({
        file: relPath,
        line: getLineNumber(source, match.index + attrMatch.index),
        rule,
        detail: `<${tagName}> must not override font size via ${attrName} ("${fontMatch[1]}")`,
      });
    }
  }
}

export function checkTypographySource(
  relPath: string,
  source: string,
): TypographyViolation[] {
  const normalizedRel = relPath.replace(/\\/g, "/");
  const violations: TypographyViolation[] = [];

  if (!ALLOWLISTED_MONOGRAM_FILES.has(normalizedRel)) {
    ARBITRARY_FONT_SIZE_RE.lastIndex = 0;
    let arbMatch: RegExpExecArray | null;
    while ((arbMatch = ARBITRARY_FONT_SIZE_RE.exec(source)) !== null) {
      violations.push({
        file: normalizedRel,
        line: getLineNumber(source, arbMatch.index),
        rule: "arbitrary-font-size",
        detail: `Forbidden arbitrary font size "${arbMatch[0]}". Use text-xs (12px minimum) or text-sm.`,
      });
    }
  }

  checkControlAttributeOverrides(
    source,
    normalizedRel,
    ["Input", "PasswordInput", "Textarea"],
    "className",
    "control-font-override",
    violations,
  );

  checkControlAttributeOverrides(
    source,
    normalizedRel,
    ["CustomSelect"],
    "triggerClassName",
    "select-trigger-font-override",
    violations,
  );

  return violations;
}

export function checkTypography(
  options: TypographyCheckOptions = {},
): TypographyCheckResult {
  const rootDir = options.rootDir || process.cwd();
  const readFile =
    options.readFile ||
    ((filePath: string) => fs.readFileSync(filePath, "utf8"));
  const files =
    options.files || collectTsxFiles(path.join(rootDir, "apps/web/src"));

  const violations: TypographyViolation[] = [];

  for (const absPath of files) {
    const relPath = path.relative(rootDir, absPath).replace(/\\/g, "/");
    if (relPath.endsWith(".spec.tsx") || relPath.endsWith(".test.tsx")) {
      continue;
    }
    const content = readFile(absPath);
    violations.push(...checkTypographySource(relPath, content));
  }

  return {
    passed: violations.length === 0,
    checkedFiles: files.length,
    violations,
  };
}

if (process.argv[1] && process.argv[1].endsWith("check-typography.ts")) {
  console.log(
    "==================================================================",
  );
  console.log("   CI ARCHITECTURE GATE: FRONTEND TYPOGRAPHY SCALE AUDIT");
  console.log(
    "==================================================================",
  );

  const result = checkTypography();
  if (!result.passed) {
    console.error(
      `❌ Typography scale violations found (${result.violations.length}):`,
    );
    for (const v of result.violations) {
      console.error(`  - [${v.rule}] ${v.file}:${v.line} — ${v.detail}`);
    }
    console.error(
      "==================================================================",
    );
    process.exit(1);
  }

  console.log(
    `✅ CI Gate 'lint:typography' PASSED! Audited ${result.checkedFiles} TSX files.`,
  );
  console.log(
    "   • Zero arbitrary micro/custom font sizes outside monogram primitives",
  );
  console.log(
    "   • Zero font-size class overrides on Input / PasswordInput / Textarea",
  );
  console.log("   • Zero triggerClassName font-size overrides on CustomSelect");
  console.log(
    "==================================================================",
  );
  process.exit(0);
}
