import { describe, expect, it } from "vitest";
import { buildVerificationSteps, resolveStepOutcome } from "../check-all.ts";

describe("check-all pipeline builder", () => {
  it("schedules 17 architecture gates plus test:coverage and build by default (19 steps)", () => {
    const steps = buildVerificationSteps();
    expect(steps).toHaveLength(19);
    expect(steps.find((s) => s.id === "test")?.command).toBe(
      "pnpm test:coverage",
    );
    expect(steps.some((s) => s.id === "build")).toBe(true);
    expect(steps.some((s) => s.id === "test:e2e")).toBe(false);
  });

  it("omits test and build in fastOnly mode and appends test:e2e when withE2e is enabled", () => {
    const fastSteps = buildVerificationSteps({ fastOnly: true });
    expect(fastSteps).toHaveLength(17);
    expect(fastSteps.some((s) => s.category === "test")).toBe(false);
    expect(fastSteps.some((s) => s.category === "build")).toBe(false);

    const fullE2eSteps = buildVerificationSteps({
      fastOnly: false,
      withBuild: true,
      withE2e: true,
    });
    expect(fullE2eSteps).toHaveLength(20);
    expect(fullE2eSteps[fullE2eSteps.length - 1]?.id).toBe("test:e2e");
  });

  it("treats null status or terminated signal as failure while preserving status 0 pass", () => {
    expect(resolveStepOutcome({ status: 0 })).toEqual({ exitCode: 0 });
    expect(resolveStepOutcome({ status: null, signal: "SIGTERM" })).toEqual({
      exitCode: 1,
      failureReason: "terminated by signal SIGTERM",
    });
    expect(resolveStepOutcome({ status: null })).toEqual({
      exitCode: 1,
      failureReason: "exit code 1",
    });
  });
});
