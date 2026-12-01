import { describe, expect, it } from "vitest";
import {
  diffTestDeclarations,
  extractTestDeclarationsFromSource,
  parseNameStatusZ,
} from "../check-test-count.ts";

describe("check-test-count AST parser and diff audit", () => {
  it("extracts multiline it()/test(), .concurrent, .skip, .only, .todo, and .each declarations", () => {
    const sample = `
      import { describe, it, test } from "vitest";

      describe("suite", () => {
        it(
          "handles multiline formatting",
          async () => {
            expect(true).toBe(true);
          },
        );

        it.each([1, 2, 3])(
          "handles parameterized case %s",
          (n) => {
            expect(n).toBeGreaterThan(0);
          },
        );

        test.each\`
          a | b
          \${1} | \${2}
        \`("handles tagged template case", () => {});

        test.concurrent("runs concurrently", async () => {});
        it.skip("skipped case", () => {});
        it.only("focused case", () => {});
        test.todo("future case");

        // Ignored inside string or helper identifier
        const msg = 'it("fake inside string")';
      });
    `;

    const extracted = extractTestDeclarationsFromSource(
      sample,
      "sample.spec.ts",
    );
    expect(extracted.map((d) => [d.kind, d.title])).toEqual([
      ["it", "handles multiline formatting"],
      ["it.each", "handles parameterized case %s"],
      ["test.each", "handles tagged template case"],
      ["test.concurrent", "runs concurrently"],
      ["it.skip", "skipped case"],
      ["it.only", "focused case"],
      ["test.todo", "future case"],
    ]);
  });

  it("computes added, removed, and netNew counts accurately", () => {
    const diff = diffTestDeclarations(
      [
        { file: "a.spec.ts", title: "old test 1" },
        { file: "a.spec.ts", title: "kept test" },
      ],
      [
        { file: "a.spec.ts", title: "kept test" },
        { file: "a.spec.ts", title: "new multiline test" },
        { file: "b.spec.ts", title: "parameterized %s" },
      ],
    );

    expect(diff.addedTests).toEqual(["new multiline test", "parameterized %s"]);
    expect(diff.removedTests).toEqual(["old test 1"]);
    expect(diff.netNew).toBe(1);
  });

  it("ignores Playwright runtime skip/fixme/fail annotations while counting declarations with string constants or details objects and parsing -z paths", () => {
    const sample = `
      import { test } from "@playwright/test";
      const SURVIVING_TITLE = "surviving constant title";
      const SKIPPED_TITLE = "skipped constant title";
      const SKIP_REASON = "dynamic skip reason";

      test(SURVIVING_TITLE, async () => {
        test.skip(Boolean(process.env.CI), "skip in CI");
        test.skip(true, SKIP_REASON);
        test.skip("skip reason only");
        test.skip(({ browserName }) => browserName === "webkit");
        test.fixme(process.platform === "win32", "flaky on windows");
        test.fail();
        test.skip();
      });

      test.skip("declared skipped test", async () => {});
      test.skip(SKIPPED_TITLE, async () => {});
      test.fixme("declared fixme test", async () => {});
      test.fail("declared failing test", { tag: "@e2e" }, async () => {});
    `;
    const extracted = extractTestDeclarationsFromSource(sample, "e2e.spec.ts");
    expect(extracted.map((d) => [d.kind, d.title])).toEqual([
      ["test", "SURVIVING_TITLE"],
      ["test.skip", "declared skipped test"],
      ["test.skip", "SKIPPED_TITLE"],
      ["test.fixme", "declared fixme test"],
      ["test.fail", "declared failing test"],
    ]);

    const parsed = parseNameStatusZ(
      "M\0apps/web/src/café.spec.ts\0D\0apps/api/src/ leading-space.spec.ts\0",
    );
    expect(parsed).toEqual([
      { status: "M", filePath: "apps/web/src/café.spec.ts" },
      { status: "D", filePath: "apps/api/src/ leading-space.spec.ts" },
    ]);
  });
});
