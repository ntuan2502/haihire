import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useIsMobile } from "./use-mobile";

describe("useIsMobile", () => {
  it("tracks viewport width changes via matchMedia listener and cleans up on unmount", () => {
    let changeHandler: (() => void) | undefined;
    const removeEventListener = vi.fn();

    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        addEventListener: (_evt: string, cb: () => void) => {
          changeHandler = cb;
        },
        removeEventListener,
      })),
    });

    Object.defineProperty(window, "innerWidth", {
      writable: true,
      value: 1024,
    });
    const { result, unmount } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);

    act(() => {
      Object.defineProperty(window, "innerWidth", {
        writable: true,
        value: 390,
      });
      changeHandler?.();
    });
    expect(result.current).toBe(true);

    unmount();
    expect(removeEventListener).toHaveBeenCalledTimes(1);
  });
});
