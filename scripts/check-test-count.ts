#!/usr/bin/env tsx
import { execFileSync } from "node:child_process";
import ts from "typescript";

export interface TestDeclaration {
  title: string;
  kind: string;
  line: number;
}

const TEST_REGISTRARS = new Set(["it", "test"]);
const TEST_MODIFIERS = new Set([
  "only",
  "skip",
  "todo",
  "concurrent",
  "fails",
  "fail",
  "fixme",
]);
const ANNOTATION_CAPABLE_MODIFIERS = new Set(["skip", "fixme", "fail"]);

function extractStringArg(node: ts.Expression | undefined): string {
  if (!node) return "<unnamed>";
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  if (ts.isTemplateExpression(node)) {
    return node.head.text + "...";
  }
  return node.getText();
}

function isRegistrarChain(expr: ts.Expression): {
  valid: boolean;
  hasEach: boolean;
  kind: string;
} {
  if (ts.isIdentifier(expr) && TEST_REGISTRARS.has(expr.text)) {
    return { valid: true, hasEach: false, kind: expr.text };
  }
  if (ts.isPropertyAccessExpression(expr)) {
    const propName = expr.name.text;
    const base = isRegistrarChain(expr.expression);
    if (!base.valid) return { valid: false, hasEach: false, kind: "" };
    if (propName === "each") {
      return { valid: true, hasEach: true, kind: `${base.kind}.each` };
    }
    if (TEST_MODIFIERS.has(propName)) {
      return {
        valid: true,
        hasEach: base.hasEach,
        kind: `${base.kind}.${propName}`,
      };
    }
  }
  return { valid: false, hasEach: false, kind: "" };
}

function isStringLikeLiteral(node: ts.Expression | undefined): boolean {
  if (!node) return false;
  return (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateExpression(node)
  );
}

function isNonFunctionLiteral(node: ts.Expression | undefined): boolean {
  if (!node) return true;
  if (isStringLikeLiteral(node)) return true;
  if (
    ts.isNumericLiteral(node) ||
    node.kind === ts.SyntaxKind.TrueKeyword ||
    node.kind === ts.SyntaxKind.FalseKeyword ||
    node.kind === ts.SyntaxKind.NullKeyword ||
    ts.isObjectLiteralExpression(node) ||
    ts.isArrayLiteralExpression(node)
  ) {
    return true;
  }
  return false;
}

function isConditionLikeFirstArg(node: ts.Expression | undefined): boolean {
  if (!node) return false;
  if (
    node.kind === ts.SyntaxKind.TrueKeyword ||
    node.kind === ts.SyntaxKind.FalseKeyword ||
    ts.isArrowFunction(node) ||
    ts.isFunctionExpression(node) ||
    ts.isCallExpression(node)
  ) {
    return true;
  }
  if (
    ts.isPrefixUnaryExpression(node) &&
    node.operator === ts.SyntaxKind.ExclamationToken
  ) {
    return true;
  }
  if (ts.isBinaryExpression(node)) {
    return node.operatorToken.kind !== ts.SyntaxKind.PlusToken;
  }
  return false;
}

function isRuntimeAnnotationCall(
  chainKind: string,
  args: readonly ts.Expression[],
): boolean {
  if (args.length === 0) return true;
  const lastSegment = chainKind.split(".").pop() ?? "";
  if (!ANNOTATION_CAPABLE_MODIFIERS.has(lastSegment)) {
    // Only `.skip`, `.fixme`, and `.fail` have Playwright runtime annotation overloads;
    // regular `it(TITLE_CONST, fn)` / `test(TITLE_CONST, fn)` remain declarations.
    return false;
  }

  // Runtime annotations: `test.skip()`, `test.skip("reason")`, `test.skip(cond)`, `test.skip(({ browserName }) => ...)`
  if (args.length < 2) return true;

  // Declaration 2-arg form: `test.{skip,fixme,fail}(titleExpr, callbackFn)`
  if (args.length === 2) {
    if (isConditionLikeFirstArg(args[0])) return true;
    if (isNonFunctionLiteral(args[1])) return true;
    return false;
  }

  // Declaration 3-arg form: `test.{skip,fixme,fail}(titleExpr, detailsObj, callbackFn)`
  return (
    isConditionLikeFirstArg(args[0]) ||
    isStringLikeLiteral(args[1]) ||
    isStringLikeLiteral(args[2])
  );
}

/**
 * Parses NUL-delimited `git diff --name-status -z --no-renames` output without trimming filenames.
 */
export function parseNameStatusZ(
  raw: string,
): Array<{ status: string; filePath: string }> {
  const fields = raw.split("\0");
  const entries: Array<{ status: string; filePath: string }> = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const status = fields[i];
    const filePath = fields[i + 1];
    if (!status || filePath === undefined || filePath === "") continue;
    entries.push({ status, filePath });
  }
  return entries;
}

/**
 * Extracts test declarations (`it`/`test`, multiline declarations, `.each`,
 * `.concurrent`, `.skip`, `.only`, `.todo`, `.fails`) using TypeScript's AST.
 */
export function extractTestDeclarationsFromSource(
  source: string,
  fileName = "test.spec.ts",
): TestDeclaration[] {
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const declarations: TestDeclaration[] = [];

  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const expr = node.expression;

      // Case 1: Curried `.each` call: `it.each(cases)("title %s", ...)` or ``it.each`...`("title", ...)``
      if (ts.isCallExpression(expr) || ts.isTaggedTemplateExpression(expr)) {
        const innerTarget = ts.isCallExpression(expr)
          ? expr.expression
          : expr.tag;
        const innerChain = isRegistrarChain(innerTarget);
        if (
          innerChain.valid &&
          innerChain.hasEach &&
          node.arguments.length >= 1
        ) {
          const pos = sourceFile.getLineAndCharacterOfPosition(
            node.getStart(sourceFile),
          );
          declarations.push({
            title: extractStringArg(node.arguments[0]),
            kind: innerChain.kind,
            line: pos.line + 1,
          });
          // Visit test body callback without re-visiting the inner `.each(...)` factory expression
          for (const arg of node.arguments) {
            ts.forEachChild(arg, visit);
          }
          return;
        }
      }

      // Case 2: Standard or modifier call: `it("...")`, `test.skip("...", fn)`, `it.concurrent("...")`
      const directChain = isRegistrarChain(expr);
      if (
        directChain.valid &&
        !directChain.hasEach &&
        !isRuntimeAnnotationCall(directChain.kind, node.arguments)
      ) {
        const pos = sourceFile.getLineAndCharacterOfPosition(
          node.getStart(sourceFile),
        );
        declarations.push({
          title: extractStringArg(node.arguments[0]),
          kind: directChain.kind,
          line: pos.line + 1,
        });
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return declarations;
}

export function diffTestDeclarations(
  baseList: Array<{ file: string; title: string }>,
  targetList: Array<{ file: string; title: string }>,
): { addedTests: string[]; removedTests: string[]; netNew: number } {
  const baseCounts = new Map<string, number>();
  const targetCounts = new Map<string, number>();

  for (const item of baseList) {
    const key = `${item.file}::${item.title}`;
    baseCounts.set(key, (baseCounts.get(key) ?? 0) + 1);
  }
  for (const item of targetList) {
    const key = `${item.file}::${item.title}`;
    targetCounts.set(key, (targetCounts.get(key) ?? 0) + 1);
  }

  const allKeys = new Set([...baseCounts.keys(), ...targetCounts.keys()]);
  const addedTests: string[] = [];
  const removedTests: string[] = [];

  for (const key of allKeys) {
    const b = baseCounts.get(key) ?? 0;
    const t = targetCounts.get(key) ?? 0;
    const [, title] = key.split("::");
    if (t > b) {
      for (let i = 0; i < t - b; i++) addedTests.push(title);
    } else if (b > t) {
      for (let i = 0; i < b - t; i++) removedTests.push(title);
    }
  }

  return {
    addedTests,
    removedTests,
    netNew: targetList.length - baseList.length,
  };
}

function gitShowStrict(ref: string, filePath: string): string {
  return execFileSync("git", ["show", `${ref}:${filePath}`], {
    encoding: "utf-8",
    maxBuffer: 50 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/**
 * Automates counting added, renamed, and removed tests from git diff
 * via TypeScript AST traversal to prevent single-line regex blind spots.
 */
export function analyzeTestChanges(baseRef = "HEAD~1", targetRef = "HEAD") {
  console.log(
    `Analyzing test changes between [${baseRef}] and [${targetRef}]...\n`,
  );

  try {
    const changedRaw = execFileSync(
      "git",
      [
        "diff",
        "--name-status",
        "-z",
        "--no-renames",
        `${baseRef}..${targetRef}`,
        "--",
        "*.spec.ts",
        "*.spec.tsx",
        "*.test.ts",
        "*.test.tsx",
        "*.e2e-spec.ts",
      ],
      {
        encoding: "utf-8",
        maxBuffer: 50 * 1024 * 1024,
      },
    );

    const baseTests: Array<{ file: string; title: string }> = [];
    const targetTests: Array<{ file: string; title: string }> = [];

    for (const { status, filePath } of parseNameStatusZ(changedRaw)) {
      if (status === "M" || status === "D") {
        const baseSrc = gitShowStrict(baseRef, filePath);
        for (const decl of extractTestDeclarationsFromSource(
          baseSrc,
          filePath,
        )) {
          baseTests.push({ file: filePath, title: decl.title });
        }
      }
      if (status === "M" || status === "A") {
        const targetSrc = gitShowStrict(targetRef, filePath);
        for (const decl of extractTestDeclarationsFromSource(
          targetSrc,
          filePath,
        )) {
          targetTests.push({ file: filePath, title: decl.title });
        }
      }
    }

    const { addedTests, removedTests, netNew } = diffTestDeclarations(
      baseTests,
      targetTests,
    );
    const addedCount = addedTests.length;
    const removedCount = removedTests.length;

    console.log("=================================================");
    console.log("            TEST SUITE DIFF AUDIT REPORT         ");
    console.log("=================================================");
    console.log(`Added test declarations (+it/+test):   ${addedCount}`);
    console.log(`Removed test declarations (-it/-test): ${removedCount}`);
    console.log(`Net New Tests:                         ${netNew}`);
    console.log("=================================================\n");

    if (addedTests.length > 0) {
      console.log("Added Tests:");
      addedTests.forEach((t, i) => console.log(`  ${i + 1}. + ${t}`));
    }
    if (removedTests.length > 0) {
      console.log("\nRemoved / Renamed Old Tests:");
      removedTests.forEach((t, i) => console.log(`  ${i + 1}. - ${t}`));
    }

    if (netNew < 0 && process.env.ALLOW_TEST_DELETION !== "true") {
      console.error(
        `[FAIL] Test count regression detected (netNew=${netNew}). Set ALLOW_TEST_DELETION=true to override.`,
      );
      process.exit(1);
    }

    return { addedCount, removedCount, netNew };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Failed to calculate test diff:", message);
    process.exit(1);
  }
}

export function resolveDefaultBaseRef(): string {
  if (process.env.TEST_DIFF_BASE) {
    return process.env.TEST_DIFF_BASE;
  }
  if (process.env.GITHUB_BASE_REF) {
    try {
      return execFileSync(
        "git",
        ["merge-base", `origin/${process.env.GITHUB_BASE_REF}`, "HEAD"],
        { encoding: "utf-8" },
      ).trim();
    } catch {
      // Fallback when remote base branch ref is not fetched
    }
  }
  return "HEAD~1";
}

if (
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("scripts/check-test-count.ts")
) {
  const args = process.argv.slice(2);
  const base = args[0] || resolveDefaultBaseRef();
  const target = args[1] || "HEAD";
  analyzeTestChanges(base, target);
}
