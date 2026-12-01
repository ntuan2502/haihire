#!/usr/bin/env tsx
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve, join, extname } from "node:path";
import {
  parseDocumentedEnvKeys,
  scanCodebaseEnvVariables,
} from "./check-env-sync.ts";
import {
  collectRepoStats,
  generateStatsMarkdown,
  statsBlockPattern,
  statsDocument,
  detectPreReleasePackages,
} from "./generate-docs-stats.ts";

export interface CheckResult {
  checkName: string;
  passed: boolean;
  message: string;
  details?: string[];
}

export function extractRepoPathsFromLine(line: string): string[] {
  const pathRegex =
    /(?:[`"'\s(]|^)((?:apps\/api|apps\/web|packages|scripts|docs)\/[a-zA-Z0-9._/[\]()-]+)(?=$|[`"'\s),:;])/g;
  const results: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = pathRegex.exec(line)) !== null) {
    let candidate = match[1].replace(/[.,:;]+$/, "");
    // Balance parentheses when markdown links wrap a path like [text](apps/web/src/app/(workspace)/layout.tsx)
    while (candidate.endsWith(")")) {
      const openCount = (candidate.match(/\(/g) || []).length;
      const closeCount = (candidate.match(/\)/g) || []).length;
      if (closeCount > openCount) {
        candidate = candidate.slice(0, -1).replace(/[.,:;]+$/, "");
      } else {
        break;
      }
    }
    if (candidate) {
      results.push(candidate);
    }
  }
  return results;
}

function getMarkdownFiles(dir: string, fileList: string[] = []): string[] {
  if (!existsSync(dir)) return fileList;
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name !== "node_modules" &&
        entry.name !== ".next" &&
        entry.name !== "dist" &&
        entry.name !== ".git" &&
        entry.name !== "coverage" &&
        entry.name !== "archive" &&
        entry.name !== "reports" // Historical reports contain diffs of deleted files
      ) {
        getMarkdownFiles(fullPath, fileList);
      }
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

function resolveWorkspaceRoot(explicitRoot?: string): string {
  if (explicitRoot) return explicitRoot;
  let curr = process.cwd();
  while (curr && curr !== resolve(curr, "..")) {
    if (existsSync(join(curr, "pnpm-workspace.yaml"))) {
      return curr;
    }
    curr = resolve(curr, "..");
  }
  return resolve(import.meta.dirname, "..");
}

// -----------------------------------------------------------------------------
// Check 1: Path Existence Across Markdown Docs
// -----------------------------------------------------------------------------
export function checkPathExistence(explicitRoot?: string): CheckResult {
  const root = resolveWorkspaceRoot(explicitRoot);
  const mdFiles: string[] = [];

  const targetDirs = [join(root, "docs")];
  for (const d of targetDirs) {
    getMarkdownFiles(d, mdFiles);
  }

  const individualFiles = [join(root, "README.md"), join(root, "AGENTS.md")];
  for (const f of individualFiles) {
    if (existsSync(f)) mdFiles.push(f);
  }

  const brokenPaths: string[] = [];

  for (const filePath of mdFiles) {
    const content = readFileSync(filePath, "utf-8");
    const lines = content.split("\n");
    let inCodeBlock = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (trimmed.startsWith("```")) {
        inCodeBlock = !inCodeBlock;
        continue;
      }

      // Skip lines inside code blocks or example placeholders
      if (
        inCodeBlock ||
        line.includes("...") ||
        line.includes("<") ||
        line.includes("*") ||
        line.includes("${") ||
        line.includes("docs/comments/logs")
      ) {
        continue;
      }

      for (const candidate of extractRepoPathsFromLine(line)) {
        // Skip build artifacts and templates
        if (
          candidate.includes("...") ||
          candidate.endsWith("/") ||
          candidate.endsWith(".") ||
          candidate.includes("/dist/") ||
          candidate.includes("/.next/") ||
          candidate.includes("/coverage/") ||
          candidate.includes("/node_modules/")
        ) {
          continue;
        }

        const absoluteTarget = resolve(root, candidate);
        if (!existsSync(absoluteTarget)) {
          // Next.js App Router dynamic segments (e.g. apps/web/src/app/(workspace)/jobs/[id]/...) are literal filenames on disk
          const isNextAppBracketPath =
            candidate.startsWith("apps/web/src/app/") &&
            candidate.includes("[");
          if (
            isNextAppBracketPath ||
            (!candidate.includes("[id]") && !candidate.includes(":id"))
          ) {
            brokenPaths.push(
              `${filePath}:${i + 1} -> '${candidate}' does not exist on disk`,
            );
          }
        }
      }
    }
  }

  const passed = brokenPaths.length === 0;
  return {
    checkName: "Check 1: Path Existence Across Markdown Documentation",
    passed,
    message: passed
      ? `All referenced repository paths in active documentation exist on disk.`
      : `Found ${brokenPaths.length} invalid repository paths referenced in docs.`,
    details: brokenPaths,
  };
}

// -----------------------------------------------------------------------------
// Check 2: Environment Variables Parity (Code vs .env.example)
// -----------------------------------------------------------------------------
export function checkEnvVarSync(explicitRoot?: string): CheckResult {
  const root = resolveWorkspaceRoot(explicitRoot);
  const devExamplePath = resolve(root, ".env.example");
  const devExampleKeys =
    parseDocumentedEnvKeys(devExamplePath) || new Set<string>();
  const { usedVars } = scanCodebaseEnvVariables(root);

  const missingInExample = Array.from(usedVars).filter(
    (v) => !devExampleKeys.has(v),
  );
  const passed = missingInExample.length === 0;

  return {
    checkName:
      "Check 2: Environment Variables Codebase vs .env.example Synchronization",
    passed,
    message: passed
      ? `All ${usedVars.size} environment variables used across codebase are documented in .env.example.`
      : `Missing ${missingInExample.length} environment variables from .env.example.`,
    details: missingInExample.map((v) => `Missing in .env.example: ${v}`),
  };
}

// -----------------------------------------------------------------------------
// Check 3: Stats Synchronization Against <!-- STATS:START -->
// -----------------------------------------------------------------------------
export function checkStatsSync(explicitRoot?: string): CheckResult {
  const root = resolveWorkspaceRoot(explicitRoot);
  const expected = generateStatsMarkdown(collectRepoStats(root));
  const statsPath = resolve(root, statsDocument);
  const actual = existsSync(statsPath)
    ? readFileSync(statsPath, "utf-8").match(statsBlockPattern)?.[0]
    : undefined;
  const normalize = (block: string) =>
    block
      .split(/\r?\n/)
      .map((line) =>
        line
          .trim()
          .replace(/\s*\|\s*/g, "|")
          .replace(/-{3,}/g, "---"),
      )
      .filter(Boolean)
      .join("\n");
  const passed =
    actual !== undefined && normalize(actual) === normalize(expected);
  return {
    checkName: "Check 3: Project Metrics Block Synchronization",
    passed,
    message: passed
      ? "Project Metrics matches the source inventory."
      : "Project Metrics is out of date or missing its stats block.",
    details: passed
      ? []
      : ["Run pnpm docs:stats:write and review the changes."],
  };
}

// -----------------------------------------------------------------------------
// Check 4: Architecture Decision Log (DECISIONS.md) Coverage for Pre-Release Packages
// -----------------------------------------------------------------------------
export function checkAdrForPreReleasePackages(
  explicitRoot?: string,
): CheckResult {
  const root = resolveWorkspaceRoot(explicitRoot);
  const preRelease = detectPreReleasePackages(root);
  const decisionsPath = resolve(root, "docs", "decisions", "DECISIONS.md");
  const legacyAdrDir = resolve(root, "docs", "adr");

  const unreferencedPackages: string[] = [];

  let decisionCorpus = "";
  if (existsSync(decisionsPath)) {
    decisionCorpus += readFileSync(decisionsPath, "utf-8") + "\n";
  } else if (existsSync(legacyAdrDir)) {
    // Transitional fallback during Phase 4 migration before Task 1 DECISIONS.md is created
    const files = readdirSync(legacyAdrDir).filter((f) => f.endsWith(".md"));
    for (const f of files) {
      decisionCorpus += readFileSync(join(legacyAdrDir, f), "utf-8") + "\n";
    }
  } else {
    return {
      checkName:
        "Check 4: Architecture Decision Log Coverage for Pre-Release Packages",
      passed: true,
      message:
        "Skipped: docs/decisions/DECISIONS.md not yet created (will be enforced in Task 1).",
    };
  }

  for (const pkg of preRelease) {
    const pkgName = pkg.startsWith("@")
      ? pkg.slice(0, pkg.indexOf("@", 1) > 0 ? pkg.indexOf("@", 1) : pkg.length)
      : pkg.split("@")[0] || pkg;

    // Check if the package name is mentioned in decisions corpus
    if (
      !decisionCorpus.toLowerCase().includes(pkgName.toLowerCase()) &&
      !decisionCorpus.toLowerCase().includes(pkg.toLowerCase())
    ) {
      unreferencedPackages.push(
        `Pre-release package '${pkg}' has no corresponding architecture decision in docs/decisions/DECISIONS.md`,
      );
    }
  }

  const passed = unreferencedPackages.length === 0;
  return {
    checkName:
      "Check 4: Architecture Decision Log Coverage for Pre-Release Packages",
    passed,
    message: passed
      ? `All ${preRelease.length} pre-release packages are formally documented in docs/decisions/DECISIONS.md.`
      : `Found ${unreferencedPackages.length} pre-release packages lacking architecture decision documentation.`,
    details: unreferencedPackages,
  };
}

// -----------------------------------------------------------------------------
// Main checkDocSync runner
// -----------------------------------------------------------------------------
export function checkDocSync(): CheckResult[] {
  return [
    checkPathExistence(),
    checkEnvVarSync(),
    checkStatsSync(),
    checkAdrForPreReleasePackages(),
  ];
}

export function runCli(): void {
  console.log(
    "==================================================================",
  );
  console.log("🔍 CI ARCHITECTURE GATE: DOCUMENTATION SYNCHRONIZATION AUDIT");
  console.log(
    "==================================================================",
  );

  const results = checkDocSync();
  let allPassed = true;

  for (const res of results) {
    if (res.passed) {
      console.log(`✅ [PASS] ${res.checkName}`);
      console.log(`   ↳ ${res.message}`);
    } else {
      console.error(`❌ [FAIL] ${res.checkName}`);
      console.error(`   ↳ ${res.message}`);
      if (res.details && res.details.length > 0) {
        for (const d of res.details.slice(0, 10)) {
          console.error(`     • ${d}`);
        }
        if (res.details.length > 10) {
          console.error(`     ... and ${res.details.length - 10} more items.`);
        }
      }
      allPassed = false;
    }
  }

  console.log(
    "==================================================================",
  );
  if (allPassed) {
    console.log(
      "✅ CI Gate 'lint:doc-sync' PASSED! All documentation is 100% in sync.",
    );
    process.exit(0);
  } else {
    console.error(
      "❌ CI Gate 'lint:doc-sync' FAILED! Resolve the documentation drift above.",
    );
    process.exit(1);
  }
}

if (
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("check-doc-sync.ts")
) {
  runCli();
}
