import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useCopyToClipboard } from "./use-copy-to-clipboard";

const { mockToastError } = vi.hoisted(() => ({
  mockToastError: vi.fn(),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    error: mockToastError,
    success: vi.fn(),
  },
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

describe("useCopyToClipboard", () => {
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(navigator, "clipboard", {
      value: originalClipboard,
      configurable: true,
    });
  });

  it("copies text safely, sets copiedKey, and resets after resetDelayMs", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { result } = renderHook(() =>
      useCopyToClipboard({ resetDelayMs: 1500 }),
    );

    let ok = false;
    await act(async () => {
      ok = await result.current.copy(
        "https://haihire.com/careers/acme",
        "link-1",
      );
    });

    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith("https://haihire.com/careers/acme");
    expect(result.current.copiedKey).toBe("link-1");
    expect(result.current.copied).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(result.current.copiedKey).toBeNull();
    expect(result.current.copied).toBe(false);
  });

  it("catches rejected clipboard writes and shows localized error toast", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("Permission denied"));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { result } = renderHook(() => useCopyToClipboard());

    let ok = true;
    await act(async () => {
      ok = await result.current.copy("secret");
    });

    expect(ok).toBe(false);
    expect(mockToastError).toHaveBeenCalledWith("common.copyFailed");
    expect(result.current.copied).toBe(false);
  });

  it("handles missing clipboard API with custom error message and cleans timers on unmount", async () => {
    const clearSpy = vi.spyOn(globalThis, "clearTimeout");
    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
    });

    const { result } = renderHook(() =>
      useCopyToClipboard({ errorMessage: "Clipboard unavailable" }),
    );
    await act(async () => {
      await result.current.copy("abc");
    });
    expect(mockToastError).toHaveBeenCalledWith("Clipboard unavailable");

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { result: result2, unmount } = renderHook(() =>
      useCopyToClipboard({ resetDelayMs: 3000 }),
    );
    await act(async () => {
      await result2.current.copy("abc", "k1");
    });
    unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });
});
