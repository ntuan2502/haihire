import { describe, expect, it } from "vitest";
import {
  diffTestDeclarations,
  extractTestDeclarationsFromSource,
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
});
