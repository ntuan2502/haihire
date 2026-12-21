import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clampPreviewDevice,
  getAllowedPreviewDevices,
  usePreviewDeviceCapability,
} from "./use-preview-device-capability";

let mockIsMobile = false;
let mockIsBelowLg = false;

vi.mock("./use-mobile", () => ({
  useIsMobile: () => mockIsMobile,
}));

vi.mock("./use-below-lg", () => ({
  useIsBelowLg: () => mockIsBelowLg,
}));

describe("usePreviewDeviceCapability", () => {
  beforeEach(() => {
    mockIsMobile = false;
    mockIsBelowLg = false;
  });

  it("computes allowed devices and clamps strictly downwards", () => {
    expect(getAllowedPreviewDevices("desktop")).toEqual([
      "desktop",
      "tablet",
      "mobile",
    ]);
    expect(getAllowedPreviewDevices("tablet")).toEqual(["tablet", "mobile"]);
    expect(getAllowedPreviewDevices("mobile")).toEqual(["mobile"]);

    expect(clampPreviewDevice("desktop", "desktop")).toBe("desktop");
    expect(clampPreviewDevice("desktop", "tablet")).toBe("tablet");
    expect(clampPreviewDevice("mobile", "tablet")).toBe("mobile");
    expect(clampPreviewDevice("desktop", "mobile")).toBe("mobile");
    expect(clampPreviewDevice("tablet", "mobile")).toBe("mobile");
  });

  it("allows all three preview devices on desktop viewports", () => {
    mockIsMobile = false;
    mockIsBelowLg = false;

    const { result, rerender } = renderHook(
      ({ req }) => usePreviewDeviceCapability(req),
      { initialProps: { req: "desktop" as const } },
    );
    expect(result.current).toEqual({
      maxDevice: "desktop",
      allowedDevices: ["desktop", "tablet", "mobile"],
      effectiveDevice: "desktop",
      frameDevice: "desktop",
      canSwitchDevice: true,
    });

    rerender({ req: "tablet" as const });
    expect(result.current.frameDevice).toBe("tablet");

    rerender({ req: "mobile" as const });
    expect(result.current.frameDevice).toBe("mobile");
  });

  it("restricts tablet viewports to tablet and mobile without a nested tablet frame", () => {
    mockIsMobile = false;
    mockIsBelowLg = true;

    const { result, rerender } = renderHook(
      ({ req }) => usePreviewDeviceCapability(req),
      { initialProps: { req: "desktop" as const } },
    );
    expect(result.current).toEqual({
      maxDevice: "tablet",
      allowedDevices: ["tablet", "mobile"],
      effectiveDevice: "tablet",
      frameDevice: "desktop",
      canSwitchDevice: true,
    });

    rerender({ req: "mobile" as const });
    expect(result.current.effectiveDevice).toBe("mobile");
    expect(result.current.frameDevice).toBe("mobile");
  });

  it("locks mobile viewports to native mobile preview with switcher disabled", () => {
    mockIsMobile = true;
    mockIsBelowLg = true;

    const { result } = renderHook(
      ({ req }) => usePreviewDeviceCapability(req),
      { initialProps: { req: "desktop" as const } },
    );
    expect(result.current).toEqual({
      maxDevice: "mobile",
      allowedDevices: ["mobile"],
      effectiveDevice: "mobile",
      frameDevice: "desktop",
      canSwitchDevice: false,
    });
  });
});
