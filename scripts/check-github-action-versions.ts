import * as fs from "node:fs";
import * as path from "node:path";
import { LineCounter, isPair, isScalar, parseDocument, visit } from "yaml";

export interface ActionViolation {
  file: string;
  line: number;
  action: string;
  currentVersion: string;
  minimumVersion: string;
  message: string;
}

export interface CheckGithubActionOptions {
  workflowsDir?: string;
  actionsDir?: string;
  files?: Record<string, string>; // Optional virtual file map for testing
}

export interface CheckGithubActionResult {
  passed: boolean;
  violations: ActionViolation[];
}

export const MINIMUM_ACTION_VERSIONS: Record<string, string> = {
  "dorny/paths-filter": "v4",
  "actions/checkout": "v5",
  "actions/setup-node": "v5",
  "actions/cache": "v5",
  "actions/upload-artifact": "v6",
  "actions/download-artifact": "v6",
  "aquasecurity/trivy-action": "v0.36.0",
  "github/codeql-action/upload-sarif": "v4",
  "docker/setup-buildx-action": "v4",
  "docker/login-action": "v4",
  "docker/metadata-action": "v6",
  "docker/build-push-action": "v7",
  "softprops/action-gh-release": "v3",
};

const FULL_COMMIT_SHA_REGEX = /^[0-9a-f]{40}$/i;

export function parseMajorVersion(versionStr: string): number | null {
  const parsed = parseSemver(versionStr);
  return parsed ? parsed[0] : null;
}

export function parseSemver(
  versionStr: string,
): [number, number, number] | null {
  const match = versionStr.trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/i);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = match[2] !== undefined ? Number(match[2]) : 0;
  const patch = match[3] !== undefined ? Number(match[3]) : 0;
  return [major, minor, patch];
}

function isVersionOlder(
  currentSem: [number, number, number] | null,
  minSem: [number, number, number] | null,
): boolean {
  if (!currentSem) return true;
  if (!minSem) return false;
  if (currentSem[0] !== minSem[0]) return currentSem[0] < minSem[0];
  if (currentSem[1] !== minSem[1]) return currentSem[1] < minSem[1];
  return currentSem[2] < minSem[2];
}

const EXPLICIT_SHA_VERSION_COMMENT_REGEX =
  /(?:^|[\s;(])(v\d+(?:\.\d+){0,2})(?=$|[\s;),])/i;

export function auditWorkflowContent(
  content: string,
  filePath: string,
): ActionViolation[] {
  const violations: ActionViolation[] = [];
  const lineCounter = new LineCounter();
  const doc = parseDocument(content, { lineCounter });

  const refs: Array<{
    usesValue: string;
    line: number;
    trailingComment: string;
  }> = [];

  visit(doc, {
    Pair(_key, pair) {
      if (!isPair(pair) || !isScalar(pair.key) || pair.key.value !== "uses") {
        return;
      }
      if (!isScalar(pair.value) || typeof pair.value.value !== "string") {
        return;
      }
      const rangeStart = pair.value.range?.[0] ?? pair.key.range?.[0] ?? 0;
      const line = lineCounter.linePos(rangeStart).line;
      const comment = (pair.value.comment ?? "").trim();
      refs.push({
        usesValue: pair.value.value.trim(),
        line,
        trailingComment: comment,
      });
    },
  });

  for (const ref of refs) {
    const atIndex = ref.usesValue.lastIndexOf("@");
    if (atIndex <= 0) continue;

    const action = ref.usesValue.slice(0, atIndex).trim();
    const rawRef = ref.usesValue.slice(atIndex + 1).trim();
    const trailingComment = ref.trailingComment;

    const minVersionStr = MINIMUM_ACTION_VERSIONS[action];
    if (!minVersionStr) continue;

    const minSem = parseSemver(minVersionStr);
    let versionForCheck = rawRef;
    let displayRef = rawRef;

    if (FULL_COMMIT_SHA_REGEX.test(rawRef)) {
      const commentVersion = trailingComment.match(
        EXPLICIT_SHA_VERSION_COMMENT_REGEX,
      )?.[1];
      if (!commentVersion) {
        // Full 40-char commit SHA pin without an explicit v-prefixed version annotation
        continue;
      }
      versionForCheck = commentVersion;
      displayRef = `${rawRef} (# ${commentVersion})`;
    }

    const currentSem = parseSemver(versionForCheck);
    if (isVersionOlder(currentSem, minSem)) {
      const message =
        action === "aquasecurity/trivy-action"
          ? `${action}@${displayRef} is deprecated or unpinned. Use ${action}@${minVersionStr} or newer.`
          : `${action}@${displayRef} is deprecated (Node 20). Use ${action}@${minVersionStr} or newer.`;

      violations.push({
        file: filePath,
        line: ref.line,
        action,
        currentVersion: displayRef,
        minimumVersion: minVersionStr,
        message,
      });
    }
  }

  return violations;
}

export function checkGithubActionVersions(
  options: CheckGithubActionOptions = {},
): CheckGithubActionResult {
  const violations: ActionViolation[] = [];

  if (options.files) {
    for (const [filePath, content] of Object.entries(options.files)) {
      violations.push(...auditWorkflowContent(content, filePath));
    }
    return {
      passed: violations.length === 0,
      violations,
    };
  }

  const workflowsDir =
    options.workflowsDir || path.join(process.cwd(), ".github/workflows");

  if (fs.existsSync(workflowsDir)) {
    const workflowFiles = fs
      .readdirSync(workflowsDir)
      .filter((f) => f.endsWith(".yml") || f.endsWith(".yaml"));

    for (const file of workflowFiles) {
      const fullPath = path.join(workflowsDir, file);
      const content = fs.readFileSync(fullPath, "utf-8");
      violations.push(...auditWorkflowContent(content, file));
    }
  }

  const actionsDir =
    options.actionsDir ??
    (options.workflowsDir
      ? undefined
      : path.join(process.cwd(), ".github/actions"));

  if (actionsDir && fs.existsSync(actionsDir)) {
    const entries = fs.readdirSync(actionsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      for (const fileName of ["action.yml", "action.yaml"]) {
        const fullPath = path.join(actionsDir, entry.name, fileName);
        if (!fs.existsSync(fullPath)) continue;
        const content = fs.readFileSync(fullPath, "utf-8");
        violations.push(
          ...auditWorkflowContent(
            content,
            path.posix.join("actions", entry.name, fileName),
          ),
        );
      }
    }
  }

  return {
    passed: violations.length === 0,
    violations,
  };
}

// Direct CLI execution
if (
  process.argv[1] &&
  process.argv[1].endsWith("check-github-action-versions.ts")
) {
  console.log(
    "==================================================================",
  );
  console.log("   CI ARCHITECTURE GATE: GITHUB ACTION MINIMUM VERSIONS AUDIT");
  console.log(
    "==================================================================",
  );

  const result = checkGithubActionVersions();

  if (!result.passed) {
    console.error(
      "❌ CI Gate 'lint:github-action-versions' FAILED with violations:",
    );
    for (const v of result.violations) {
      console.error(`   • [${v.file}:${v.line}] ${v.message}`);
    }
    process.exit(1);
  }

  console.log(
    "✅ CI Gate 'lint:github-action-versions' PASSED! All action versions conform to Node 24 policy.",
  );
  for (const [action, min] of Object.entries(MINIMUM_ACTION_VERSIONS)) {
    console.log(`   • ${action.padEnd(35)} >= ${min}`);
  }
  console.log(
    "==================================================================",
  );
}
