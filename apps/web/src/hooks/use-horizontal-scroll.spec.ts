import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useHorizontalScroll } from "./use-horizontal-scroll";

describe("useHorizontalScroll", () => {
  it("detects left and right overflow edges and scrolls smoothly after lazy mount", () => {
    const { result } = renderHook(() => useHorizontalScroll<HTMLDivElement>());
    const scrollByMock = vi.fn();
    const el = document.createElement("div");

    Object.defineProperties(el, {
      scrollLeft: { value: 0, writable: true, configurable: true },
      clientWidth: { value: 200, configurable: true },
      scrollWidth: { value: 400, configurable: true },
    });
    el.scrollBy = scrollByMock;

    act(() => {
      result.current.ref(el);
    });

    expect(result.current.canScrollLeft).toBe(false);
    expect(result.current.canScrollRight).toBe(true);

    act(() => {
      Object.defineProperty(el, "scrollLeft", {
        value: 200,
        writable: true,
        configurable: true,
      });
      result.current.updateScrollState();
    });

    expect(result.current.canScrollLeft).toBe(true);
    expect(result.current.canScrollRight).toBe(false);

    act(() => {
      result.current.scrollBy(-180);
    });

    expect(scrollByMock).toHaveBeenCalledWith({
      left: -180,
      behavior: "smooth",
    });
  });
});
