import * as fs from "node:fs";
import * as path from "node:path";

export interface LinkViolation {
  sourceFile: string;
  lineNumber: number;
  linkText: string;
  rawTarget: string;
  reason: string;
}

export interface MarkdownLinkAuditResult {
  filesScanned: number;
  violations: LinkViolation[];
  compliant: boolean;
}

function getMarkdownFiles(dir: string, fileList: string[] = []): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name !== "node_modules" &&
        entry.name !== ".next" &&
        entry.name !== "dist" &&
        entry.name !== ".git" &&
        entry.name !== "archive"
      ) {
        getMarkdownFiles(fullPath, fileList);
      }
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

export function auditMarkdownLinks(
  rootDir = process.cwd(),
): MarkdownLinkAuditResult {
  const targetDirs = [path.join(rootDir, "docs")];
  const individualFiles = [
    path.join(rootDir, "AGENTS.md"),
    path.join(rootDir, "README.md"),
    path.join(rootDir, "CHANGELOG.md"),
    path.join(rootDir, "CONTRIBUTING.md"),
    path.join(rootDir, "apps", "api", "README.md"),
    path.join(rootDir, "apps", "web", "README.md"),
    path.join(rootDir, "packages", "shared", "README.md"),
  ];

  const filesToScan: string[] = [];
  for (const dir of targetDirs) {
    if (fs.existsSync(dir)) {
      getMarkdownFiles(dir, filesToScan);
    }
  }
  for (const f of individualFiles) {
    if (fs.existsSync(f)) {
      filesToScan.push(f);
    }
  }

  const violations: LinkViolation[] = [];
  // Regex supporting nested brackets in link text, e.g. [`jobs/[id]/page.tsx`](...)
  const linkRegex = /\[((?:\[[^\]]*\]|[^\]])+)\]\(([^)]+)\)/g;

  for (const filePath of filesToScan) {
    const content = fs.readFileSync(filePath, "utf-8");
    const lines = content.split("\n");

    let inCodeBlock = false;

    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
      const line = lines[lineIdx];
      const trimmed = line.trim();

      if (trimmed.startsWith("```")) {
        inCodeBlock = !inCodeBlock;
        continue;
      }

      if (inCodeBlock) {
        continue;
      }

      let match: RegExpExecArray | null;
      linkRegex.lastIndex = 0;

      while ((match = linkRegex.exec(line)) !== null) {
        const text = match[1];
        const target = match[2].trim();
        const lineNumber = lineIdx + 1;

        if (
          target.startsWith("http://") ||
          target.startsWith("https://") ||
          target.startsWith("#") ||
          target.startsWith("mailto:")
        ) {
          continue;
        }

        if (target.startsWith("file:///") || target.startsWith("file://")) {
          violations.push({
            sourceFile: path.relative(rootDir, filePath).replace(/\\/g, "/"),
            lineNumber,
            linkText: text,
            rawTarget: target,
            reason:
              "Absolute file:// link detected — must use portable relative path",
          });
          continue;
        }

        if (target.includes("\\")) {
          violations.push({
            sourceFile: path.relative(rootDir, filePath).replace(/\\/g, "/"),
            lineNumber,
            linkText: text,
            rawTarget: target,
            reason:
              "Windows backslash '\\' detected — markdown links must use forward slash '/'",
          });
          continue;
        }

        const cleanTarget = target.split("#")[0];
        const resolvedPath = path.resolve(path.dirname(filePath), cleanTarget);

        if (!fs.existsSync(resolvedPath)) {
          violations.push({
            sourceFile: path.relative(rootDir, filePath).replace(/\\/g, "/"),
            lineNumber,
            linkText: text,
            rawTarget: target,
            reason: `Target file not found: ${path.relative(rootDir, resolvedPath).replace(/\\/g, "/")}`,
          });
        }
      }
    }
  }

  return {
    filesScanned: filesToScan.length,
    violations,
    compliant: violations.length === 0,
  };
}

if (
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("scripts/verify-doc-links.ts")
) {
  const result = auditMarkdownLinks();

  console.log(
    `Audited ${result.filesScanned} markdown files for link integrity, portability, and validity.`,
  );
  if (result.compliant) {
    console.log(
      "SUCCESS: 0 broken or non-portable markdown links found. All links are relative and valid!",
    );
  } else {
    console.error(
      `FAILURE: Found ${result.violations.length} markdown link violations:`,
    );
    for (const v of result.violations) {
      console.error(
        `- In ${v.sourceFile}:${v.lineNumber}: [${v.linkText}](${v.rawTarget}) -> ${v.reason}`,
      );
    }
    process.exit(1);
  }
}
