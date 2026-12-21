import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useCardTableView, useIsBelowLg } from "./use-below-lg";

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

describe("useCardTableView", () => {
  it("returns true on mobile (375px) and tablet (768px), and false on desktop (1024px, 1280px)", () => {
    let changeHandler: (() => void) | undefined;
    const listeners: Array<() => void> = [];

    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        addEventListener: (_evt: string, cb: () => void) => {
          listeners.push(cb);
          changeHandler = cb;
        },
        removeEventListener: vi.fn(),
      })),
    });

    const setWidth = (width: number) => {
      act(() => {
        Object.defineProperty(window, "innerWidth", {
          writable: true,
          value: width,
        });
        listeners.forEach((cb) => cb());
        void changeHandler;
      });
    };

    Object.defineProperty(window, "innerWidth", {
      writable: true,
      value: 1280,
    });
    const { result, unmount } = renderHook(() => useCardTableView());
    expect(result.current).toBe(false);

    setWidth(1024);
    expect(result.current).toBe(false);

    setWidth(768);
    expect(result.current).toBe(true);

    setWidth(375);
    expect(result.current).toBe(true);

    unmount();
  });
});
