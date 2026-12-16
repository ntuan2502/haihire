#!/usr/bin/env tsx
import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";

export type UiConsistencyRule =
  | "no-input-height-override"
  | "no-select-height-override"
  | "no-app-button-height-override"
  | "no-dark-unpaired-color"
  | "no-custom-segmented-switcher"
  | "no-hand-rolled-count-pill";

export interface UiConsistencyViolation {
  file: string;
  line: number;
  rule: UiConsistencyRule;
  detail: string;
}

export interface UiConsistencyCheckOptions {
  rootDir?: string;
  readFile?: (filePath: string) => string;
  files?: string[];
}

export interface UiConsistencyCheckResult {
  passed: boolean;
  checkedFiles: number;
  violations: UiConsistencyViolation[];
}

const HEIGHT_TOKEN_RE = /\b(?:(?:sm|md|lg|xl|2xl):)?h-(?:\d+|\[[^\]]+\])\b/;
const NEUTRAL_BG_RE =
  /\b(?:bg-(?:white|black|slate-\d+|gray-\d+|zinc-\d+|neutral-\d+|stone-\d+)|text-(?:slate-\d+|gray-\d+|zinc-\d+|neutral-\d+|stone-\d+|black)|border-(?:slate-\d+|gray-\d+|zinc-\d+|neutral-\d+|stone-\d+))\b/;
const CHROMATIC_LIGHT_RE =
  /\b(?:(?:hover:)?bg-(?:red|rose|amber|yellow|emerald|green|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|orange)-(?:50|100|200)|text-(?:red|rose|amber|yellow|emerald|green|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|orange)-(?:600|700|800|900)|border-(?:red|rose|amber|yellow|emerald|green|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|orange)-(?:200|300))\b/;

const HERO_CTA_HEIGHT_ALLOWLIST = new Set([
  "apps/web/src/components/landing/landing-hero.tsx",
  "apps/web/src/components/landing/landing-cta.tsx",
  "apps/web/src/components/roadmap/roadmap-view.tsx",
  "apps/web/src/components/careers/job-apply-form-view.tsx",
]);

const DARK_COLOR_ALLOWLIST = new Set([
  "apps/web/src/components/shared/device-preview-frame.tsx",
  "apps/web/src/components/shared/pdf-canvas-viewer.tsx",
  "apps/web/src/components/shared/organization-logo.tsx",
  "apps/web/src/components/email/email-html-preview.tsx",
  "apps/web/src/app/icon.tsx",
]);

const SEGMENTED_SWITCHER_ALLOWLIST = new Set([
  "apps/web/src/components/settings/settings-sub-tabs.tsx",
]);

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(full, out);
    } else if (
      (entry.name.endsWith(".tsx") || entry.name.endsWith(".ts")) &&
      !entry.name.endsWith(".spec.tsx") &&
      !entry.name.endsWith(".spec.ts") &&
      !entry.name.endsWith(".test.tsx") &&
      !entry.name.endsWith(".test.ts")
    ) {
      out.push(full);
    }
  }
  return out;
}

function getAttr(
  attrs: ts.JsxAttributes,
  name: string,
): ts.JsxAttribute | undefined {
  for (const prop of attrs.properties) {
    if (
      ts.isJsxAttribute(prop) &&
      ts.isIdentifier(prop.name) &&
      prop.name.text === name
    ) {
      return prop;
    }
  }
  return undefined;
}

function getAttrText(
  attr: ts.JsxAttribute | undefined,
  sf: ts.SourceFile,
): string {
  if (!attr || !attr.initializer) return "";
  if (ts.isStringLiteral(attr.initializer)) return attr.initializer.text;
  return attr.initializer.getText(sf);
}

function getLine(sf: ts.SourceFile, node: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

export function checkUiConsistencySource(
  relPath: string,
  source: string,
): UiConsistencyViolation[] {
  const normalizedRel = relPath.replace(/\\/g, "/");
  if (
    normalizedRel.startsWith("apps/web/src/components/ui/") ||
    normalizedRel.startsWith("apps/web/src/i18n/") ||
    normalizedRel.startsWith("apps/web/src/test/")
  ) {
    return [];
  }

  const isShared = normalizedRel.startsWith("apps/web/src/components/shared/");
  const violations: UiConsistencyViolation[] = [];

  const sf = ts.createSourceFile(
    normalizedRel,
    source,
    ts.ScriptTarget.Latest,
    true,
    normalizedRel.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

  function checkColorString(text: string, node: ts.Node) {
    if (DARK_COLOR_ALLOWLIST.has(normalizedRel)) return;
    if (!text || /\bdark:/.test(text)) return;
    // Ignore email-templates HTML strings
    if (normalizedRel.includes("email-templates")) return;

    const neutral = text.match(NEUTRAL_BG_RE);
    const chroma = text.match(CHROMATIC_LIGHT_RE);
    if (neutral || chroma) {
      const token = neutral?.[0] ?? chroma?.[0] ?? "";
      violations.push({
        file: normalizedRel,
        line: getLine(sf, node),
        rule: "no-dark-unpaired-color",
        detail: `Light-only color token "${token}" lacks a paired dark: class or semantic token.`,
      });
    }
  }

  function visit(node: ts.Node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(sf);
      const attrs = node.attributes;
      const cls = getAttrText(getAttr(attrs, "className"), sf);
      const triggerCls = getAttrText(getAttr(attrs, "triggerClassName"), sf);
      const role = getAttrText(getAttr(attrs, "role"), sf);

      // 1. no-input-height-override
      if (!isShared && (tag === "Input" || tag === "PasswordInput") && cls) {
        const match = cls.match(HEIGHT_TOKEN_RE);
        if (match) {
          violations.push({
            file: normalizedRel,
            line: getLine(sf, node),
            rule: "no-input-height-override",
            detail: `<${tag}> must not override height via className ("${match[0]}"). Default is h-9 (36px).`,
          });
        }
      }

      // 2. no-select-height-override
      if (!isShared && tag === "CustomSelect" && triggerCls) {
        const match = triggerCls.match(HEIGHT_TOKEN_RE);
        if (match) {
          violations.push({
            file: normalizedRel,
            line: getLine(sf, node),
            rule: "no-select-height-override",
            detail: `<CustomSelect> must not override height via triggerClassName ("${match[0]}"). Use default (h-9) or size="sm" (h-8).`,
          });
        }
      }

      // 3. no-app-button-height-override
      if (
        !isShared &&
        tag === "AppButton" &&
        !HERO_CTA_HEIGHT_ALLOWLIST.has(normalizedRel) &&
        cls &&
        !cls.includes("h-auto")
      ) {
        const match = cls.match(HEIGHT_TOKEN_RE);
        if (match) {
          violations.push({
            file: normalizedRel,
            line: getLine(sf, node),
            rule: "no-app-button-height-override",
            detail: `<AppButton> must not override height via className ("${match[0]}"). Use size="xs"|"sm"|"default"|"lg".`,
          });
        }
      }

      // 4. no-dark-unpaired-color on JSX className / triggerClassName
      if (cls) checkColorString(cls, node);
      if (triggerCls) checkColorString(triggerCls, node);

      // 5. no-custom-segmented-switcher
      if (
        !isShared &&
        !SEGMENTED_SWITCHER_ALLOWLIST.has(normalizedRel) &&
        (role === "tablist" ||
          (role === "group" &&
            /\bbg-muted\b/.test(cls) &&
            /\brounded-lg\b/.test(cls) &&
            /\bp-(?:0\.5|1)\b/.test(cls)))
      ) {
        violations.push({
          file: normalizedRel,
          line: getLine(sf, node),
          rule: "no-custom-segmented-switcher",
          detail: `Use <SegmentedTabs> from "@/components/shared" instead of a hand-rolled ${role} switcher.`,
        });
      }

      // 6. no-hand-rolled-count-pill
      if (
        !isShared &&
        tag === "span" &&
        /\brounded-full\b/.test(cls) &&
        /\btabular-nums\b/.test(cls) &&
        /\b(?:min-w-(?:4|5|6|\[18px\])|h-(?:4|5|\[18px\])|px-1\.5)\b/.test(cls)
      ) {
        violations.push({
          file: normalizedRel,
          line: getLine(sf, node),
          rule: "no-hand-rolled-count-pill",
          detail: `Use <CountBadge> from "@/components/shared" instead of a hand-rolled rounded-full tabular-nums pill.`,
        });
      }
    }

    // Check non-JSX string literals (e.g., color maps in lib/stages.ts or channel-badge.tsx)
    if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      !(node.parent && ts.isJsxAttribute(node.parent))
    ) {
      checkColorString(node.text, node);
    }

    ts.forEachChild(node, visit);
  }

  visit(sf);
  return violations;
}

export function checkUiConsistency(
  options: UiConsistencyCheckOptions = {},
): UiConsistencyCheckResult {
  const rootDir = options.rootDir || process.cwd();
  const readFile =
    options.readFile ||
    ((filePath: string) => fs.readFileSync(filePath, "utf8"));
  const files =
    options.files || collectSourceFiles(path.join(rootDir, "apps/web/src"));

  const violations: UiConsistencyViolation[] = [];

  for (const absPath of files) {
    const relPath = path.relative(rootDir, absPath).replace(/\\/g, "/");
    if (
      relPath.endsWith(".spec.ts") ||
      relPath.endsWith(".spec.tsx") ||
      relPath.endsWith(".test.ts") ||
      relPath.endsWith(".test.tsx")
    ) {
      continue;
    }
    const content = readFile(absPath);
    violations.push(...checkUiConsistencySource(relPath, content));
  }

  return {
    passed: violations.length === 0,
    checkedFiles: files.length,
    violations,
  };
}

if (
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("check-ui-consistency.ts")
) {
  console.log(
    "==================================================================",
  );
  console.log("   CI ARCHITECTURE GATE: FRONTEND UI DESIGN SYSTEM CONSISTENCY");
  console.log(
    "==================================================================",
  );

  const result = checkUiConsistency();
  if (!result.passed) {
    console.error(
      `❌ UI consistency violations found (${result.violations.length}):`,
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
    `✅ CI Gate 'lint:ui-consistency' PASSED! Audited ${result.checkedFiles} TS/TSX files.`,
  );
  console.log("   • Zero Input / CustomSelect / AppButton height overrides");
  console.log("   • Zero light-only color tokens missing dark: pairs");
  console.log("   • Zero hand-rolled segmented switchers or count pills");
  console.log(
    "==================================================================",
  );
  process.exit(0);
}
