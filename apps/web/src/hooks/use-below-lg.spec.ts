import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useIsBelowLg } from "./use-below-lg";

describe("useIsBelowLg", () => {
  it("tracks 1024px breakpoint via matchMedia listener and cleans up on unmount", () => {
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
    const { result, unmount } = renderHook(() => useIsBelowLg());
    expect(result.current).toBe(false);

    act(() => {
      Object.defineProperty(window, "innerWidth", {
        writable: true,
        value: 768,
      });
      changeHandler?.();
    });
    expect(result.current).toBe(true);

    unmount();
    expect(removeEventListener).toHaveBeenCalledTimes(1);
  });
});
