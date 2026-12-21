import { describe, expect, it, vi } from "vitest";
import {
  parseCliArgs,
  resolveAuditSelection,
  runWithNavigationGuard,
} from "../audit-device-layouts";
import { buildRouteCatalog } from "../device-layout-audit/profiles";
import { buildInteractiveScenarios } from "../device-layout-audit/scenarios";

describe("audit-device-layouts CLI & guards", () => {
  it("preserves explicit --max-screenshots=0 and --max-screenshots 0", () => {
    expect(parseCliArgs(["--max-screenshots=0"]).maxScreenshots).toBe(0);
    expect(parseCliArgs(["--max-screenshots", "0"]).maxScreenshots).toBe(0);
    expect(parseCliArgs([]).maxScreenshots).toBe(80);
    expect(() => parseCliArgs(["--max-screenshots=-1"])).toThrow(
      /non-negative integer/,
    );
    expect(() => parseCliArgs(["--max-screenshots", "abc"])).toThrow(
      /non-negative integer/,
    );
  });

  it("rejects missing operands and unknown filter values before login", () => {
    expect(() => parseCliArgs(["--device"])).toThrow(/missing its value/);
    expect(() => parseCliArgs(["--device", "--locale", "vi"])).toThrow(
      /missing its value/,
    );
    expect(() => parseCliArgs(["--unknown-flag", "1"])).toThrow(
      /Unknown option/,
    );

    const unknownDevice = parseCliArgs(["--device=unknown-phone"]);
    expect(() => resolveAuditSelection(unknownDevice)).toThrow(
      /Unknown --device/,
    );

    const unknownLocale = parseCliArgs(["--locale=fr"]);
    expect(() => resolveAuditSelection(unknownLocale)).toThrow(
      /Unknown --locale/,
    );

    const unknownTheme = parseCliArgs(["--theme=solarized"]);
    expect(() => resolveAuditSelection(unknownTheme)).toThrow(
      /Unknown --theme/,
    );
  });

  it("skips dependent routes and scenarios when discovery IDs are null instead of fabricating UUIDs", () => {
    const emptyIds = {
      jobId: null,
      candidateId: null,
      applicationId: null,
      trackingLinkId: null,
      orgSlug: null,
      publicJobSlug: null,
    };
    const { routes, skippedRoutes } = buildRouteCatalog(emptyIds);
    expect(
      routes.some((r) =>
        r.path.includes("00000000-0000-0000-0000-000000000001"),
      ),
    ).toBe(false);
    expect(routes.some((r) => r.id === "jobs-detail")).toBe(false);
    expect(routes.some((r) => r.id === "candidates-detail")).toBe(false);
    expect(skippedRoutes.length).toBeGreaterThanOrEqual(5);

    const { scenarios, skippedScenarios } = buildInteractiveScenarios(emptyIds);
    expect(scenarios.some((s) => s.id === "pipeline-kanban-board")).toBe(false);
    expect(skippedScenarios).toHaveLength(1);
  });

  it("uses supported calendar and attribution scenario query parameters", () => {
    const { scenarios } = buildInteractiveScenarios({
      jobId: "job-1",
      candidateId: "cand-1",
      applicationId: "app-1",
      trackingLinkId: "link-1",
      orgSlug: "demo-1",
      publicJobSlug: "job-1",
    });
    expect(
      scenarios.find((s) => s.id === "interviews-calendar-month")?.path,
    ).toBe("/interviews?viewMode=calendar&calendarMode=month");
    expect(
      scenarios.find((s) => s.id === "interviews-calendar-week")?.path,
    ).toBe("/interviews?viewMode=calendar&calendarMode=week");
    expect(scenarios.find((s) => s.id === "sourcing-log-tab")?.path).toBe(
      "/source-tracking?tab=attribution",
    );
  });

  it("skips layout evaluation and records failure when navigation guard returns false", async () => {
    const onLoaded = vi.fn().mockResolvedValue(undefined);
    const health = { navigationFailures: 0 };

    const ok = await runWithNavigationGuard(
      async () => false,
      onLoaded,
      health,
    );

    expect(ok).toBe(false);
    expect(onLoaded).not.toHaveBeenCalled();
    expect(health.navigationFailures).toBe(1);
  });
});
