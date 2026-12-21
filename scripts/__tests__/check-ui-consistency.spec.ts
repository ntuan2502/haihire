import { describe, expect, it } from "vitest";
import { checkUiConsistencySource } from "../check-ui-consistency.ts";

describe("check-ui-consistency AST gate", () => {
  it("flags height overrides on Input, CustomSelect, and AppButton", () => {
    const src = `
      export function Form() {
        return (
          <>
            <Input className="h-10 w-full" />
            <CustomSelect triggerClassName="h-9" />
            <AppButton className="h-11">Save</AppButton>
          </>
        );
      }
    `;
    const violations = checkUiConsistencySource(
      "apps/web/src/components/demo/form.tsx",
      src,
    );
    expect(violations.map((v) => v.rule)).toEqual([
      "no-input-height-override",
      "no-select-height-override",
      "no-app-button-height-override",
    ]);
  });

  it("allows h-auto on AppButton and Hero CTA allowlisted files", () => {
    const wrappingBtn = `<AppButton className="h-auto min-h-9 py-1.5">Wrap</AppButton>`;
    expect(
      checkUiConsistencySource(
        "apps/web/src/components/demo/btn.tsx",
        wrappingBtn,
      ),
    ).toEqual([]);

    const heroBtn = `<AppButton className="h-11 px-6">Get Started</AppButton>`;
    expect(
      checkUiConsistencySource(
        "apps/web/src/components/landing/landing-hero.tsx",
        heroBtn,
      ),
    ).toEqual([]);
  });

  it("flags light-only color tokens without dark: pairs", () => {
    const bad = `export const x = <div className="bg-white text-emerald-600" />;`;
    const violations = checkUiConsistencySource(
      "apps/web/src/components/demo/card.tsx",
      bad,
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe("no-dark-unpaired-color");

    const good = `export const x = <div className="bg-card text-emerald-600 dark:text-emerald-400" />;`;
    expect(
      checkUiConsistencySource("apps/web/src/components/demo/card.tsx", good),
    ).toEqual([]);
  });

  it("flags hand-rolled segmented switchers and count pills outside shared/", () => {
    const bad = `
      export function Bar() {
        return (
          <div>
            <div role="tablist" className="inline-flex bg-muted rounded-lg p-0.5" />
            <span className="inline-flex h-4 min-w-4 rounded-full tabular-nums">3</span>
          </div>
        );
      }
    `;
    const violations = checkUiConsistencySource(
      "apps/web/src/components/demo/bar.tsx",
      bad,
    );
    expect(violations.map((v) => v.rule)).toEqual([
      "no-custom-segmented-switcher",
      "no-hand-rolled-count-pill",
    ]);
  });
});
