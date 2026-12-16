import { describe, expect, it } from "vitest";
import { checkTypography, checkTypographySource } from "../check-typography.ts";

describe("check-typography CI gate", () => {
  it("allows standard Tailwind scale tokens and monogram allowlist exemptions", () => {
    const cleanSource = `
      export function SampleForm() {
        return (
          <div className="text-sm">
            <label className="text-xs font-medium text-muted-foreground">Email</label>
            <Input className="h-9 font-mono text-foreground" />
            <PasswordInput className="w-full" />
            <Textarea className="p-3 font-mono" />
            <CustomSelect<RoleFilter> size="sm" triggerClassName="w-full font-medium" />
          </div>
        );
      }
    `;
    expect(
      checkTypographySource("apps/web/src/components/sample.tsx", cleanSource),
    ).toEqual([]);

    expect(
      checkTypographySource(
        "apps/web/src/components/shared/user-avatar.tsx",
        `const XS = "size-5 text-[10px]";`,
      ),
    ).toEqual([]);
  });

  it("rejects arbitrary font sizes outside allowlisted monogram primitives", () => {
    const violations = checkTypographySource(
      "apps/web/src/components/sample.tsx",
      `<span className="text-[11px] text-muted-foreground">Hint</span>`,
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe("arbitrary-font-size");
    expect(violations[0]?.line).toBe(1);
  });

  it("rejects font-size overrides on Input, PasswordInput, Textarea, and CustomSelect triggers without flagging color utilities", () => {
    const source = [
      `<Input className="h-9 text-xs text-destructive" />`,
      `<PasswordInput className="text-sm" />`,
      `<Textarea className="sm:text-xs" />`,
      `<CustomSelect<MyType> triggerClassName="w-full text-xs text-muted-foreground" />`,
      `<Input className="text-destructive border-destructive" />`,
    ].join("\n");

    const violations = checkTypographySource(
      "apps/web/src/components/form.tsx",
      source,
    );
    expect(violations).toHaveLength(4);
    expect(violations.map((v) => v.rule)).toEqual([
      "control-font-override",
      "control-font-override",
      "control-font-override",
      "select-trigger-font-override",
    ]);
  });

  it("ignores .spec.tsx test files in directory scans", () => {
    const result = checkTypography({
      rootDir: "/repo",
      files: [
        "/repo/apps/web/src/components/sample.spec.tsx",
        "/repo/apps/web/src/components/sample.tsx",
      ],
      readFile: (p) =>
        p.endsWith(".spec.tsx")
          ? `<span className="text-[10px]" />`
          : `<span className="text-xs" />`,
    });
    expect(result.passed).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it("rejects SearchInput height overrides and ad-hoc <Search>+<Input> combos in workspace files", () => {
    const heightViolations = checkTypographySource(
      "apps/web/src/components/toolbar.tsx",
      `<SearchInput inputClassName="h-9 bg-background" />`,
    );
    expect(heightViolations).toHaveLength(1);
    expect(heightViolations[0]?.rule).toBe("search-input-height-override");

    const rawSearchViolations = checkTypographySource(
      "apps/web/src/app/(workspace)/members/page.tsx",
      `<div><Search className="h-3.5 w-3.5" /><Input placeholder="Search..." /></div>`,
    );
    expect(rawSearchViolations).toHaveLength(1);
    expect(rawSearchViolations[0]?.rule).toBe("workspace-raw-search-input");

    expect(
      checkTypographySource(
        "apps/web/src/app/(workspace)/members/page.tsx",
        `<SearchInput value={q} onChange={setQ} className="sm:w-64" />`,
      ),
    ).toEqual([]);
  });
});
