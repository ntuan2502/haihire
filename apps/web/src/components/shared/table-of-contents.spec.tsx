import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { TableOfContents, type TableOfContentsItem } from "./table-of-contents";

const SAMPLE_ITEMS: TableOfContentsItem[] = [
  { id: "section-1", label: "Overview" },
  { id: "section-2", label: "Data Collection" },
  { id: "section-3", label: "User Rights" },
];

function renderWithSections(props?: {
  scrollOffsetPx?: number;
  activeOffsetPx?: number;
}) {
  return render(
    <div>
      <TableOfContents
        items={SAMPLE_ITEMS}
        title="Contents"
        ariaLabel="Table of contents"
        scrollOffsetPx={props?.scrollOffsetPx}
        activeOffsetPx={props?.activeOffsetPx}
      />
      <section id="section-1">Overview body</section>
      <section id="section-2">Data Collection body</section>
      <section id="section-3">User Rights body</section>
    </div>,
  );
}

describe("TableOfContents", () => {
  const originalMatchMedia = window.matchMedia;
  const originalInnerHeight = window.innerHeight;
  const originalScrollY = window.scrollY;
  const originalScrollHeight = Object.getOwnPropertyDescriptor(
    document.documentElement,
    "scrollHeight",
  );

  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, "", "/");
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      writable: true,
      value: originalInnerHeight,
    });
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      writable: true,
      value: originalScrollY,
    });
    if (originalScrollHeight) {
      Object.defineProperty(
        document.documentElement,
        "scrollHeight",
        originalScrollHeight,
      );
    }
  });

  it("renders title, nav aria-label, links, and defaults active highlight to first item", () => {
    renderWithSections();

    expect(
      screen.getByRole("heading", { level: 2, name: "Contents" }),
    ).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "Table of contents" });
    const links = nav.querySelectorAll("a");
    expect(links).toHaveLength(3);
    expect(links[0]).toHaveAttribute("aria-current", "location");
    expect(links[1]).not.toHaveAttribute("aria-current");
  });

  it("smooth-scrolls with offset, updates hash, locks scroll-spy mid-scroll, and resumes on scrollend or wheel", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});

    Object.defineProperty(window, "scrollY", {
      configurable: true,
      writable: true,
      value: 200,
    });

    renderWithSections({ scrollOffsetPx: 80 });

    const s1 = document.getElementById("section-1")!;
    const s2 = document.getElementById("section-2")!;
    const s3 = document.getElementById("section-3")!;
    const s2FocusSpy = vi.spyOn(s2, "focus");

    vi.spyOn(s1, "getBoundingClientRect").mockReturnValue({
      top: -100,
    } as DOMRect);
    vi.spyOn(s2, "getBoundingClientRect").mockReturnValue({
      top: 400,
    } as DOMRect);
    vi.spyOn(s3, "getBoundingClientRect").mockReturnValue({
      top: 900,
    } as DOMRect);

    const link2 = screen.getByRole("link", { name: "Data Collection" });
    fireEvent.click(link2);

    // 400 + 200 (scrollY) - 80 (offsetPx) = 520
    expect(scrollToSpy).toHaveBeenCalledWith({
      top: 520,
      behavior: "smooth",
    });
    expect(window.location.hash).toBe("#section-2");
    expect(link2).toHaveAttribute("aria-current", "location");
    expect(s2FocusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(s2);
    expect(s2).toHaveAttribute("tabindex", "-1");

    fireEvent.blur(s2);
    expect(s2).not.toHaveAttribute("tabindex");

    // Simulate intermediate scroll frames where section-1 would look active
    vi.spyOn(s1, "getBoundingClientRect").mockReturnValue({
      top: 50,
    } as DOMRect);
    vi.spyOn(s2, "getBoundingClientRect").mockReturnValue({
      top: 300,
    } as DOMRect);

    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    // Still locked to section-2 during smooth scroll
    expect(link2).toHaveAttribute("aria-current", "location");

    // Position section-3 active and release lock via scrollend
    vi.spyOn(s2, "getBoundingClientRect").mockReturnValue({
      top: -120,
    } as DOMRect);
    vi.spyOn(s3, "getBoundingClientRect").mockReturnValue({
      top: 90,
    } as DOMRect);

    act(() => {
      window.dispatchEvent(new Event("scrollend"));
    });

    const link3 = screen.getByRole("link", { name: "User Rights" });
    expect(link3).toHaveAttribute("aria-current", "location");

    // Click section-1 then interrupt immediately with wheel
    fireEvent.click(screen.getByRole("link", { name: "Overview" }));
    act(() => {
      window.dispatchEvent(new Event("wheel"));
      window.dispatchEvent(new Event("scroll"));
    });
    expect(link3).toHaveAttribute("aria-current", "location");
  });

  it("uses auto scroll behavior when prefers-reduced-motion is reduce and does not lock scroll-spy", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    renderWithSections();

    const s1 = document.getElementById("section-1")!;
    const s2 = document.getElementById("section-2")!;
    const s3 = document.getElementById("section-3")!;

    vi.spyOn(s1, "getBoundingClientRect").mockReturnValue({
      top: 0,
    } as DOMRect);
    vi.spyOn(s2, "getBoundingClientRect").mockReturnValue({
      top: 500,
    } as DOMRect);
    vi.spyOn(s3, "getBoundingClientRect").mockReturnValue({
      top: 1000,
    } as DOMRect);

    const link2 = screen.getByRole("link", { name: "Data Collection" });
    fireEvent.click(link2);

    expect(scrollToSpy).toHaveBeenCalledWith({
      top: 404,
      behavior: "auto",
    });

    vi.spyOn(s3, "getBoundingClientRect").mockReturnValue({
      top: 80,
    } as DOMRect);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });

    expect(screen.getByRole("link", { name: "User Rights" })).toHaveAttribute(
      "aria-current",
      "location",
    );
  });

  it("does not intercept modified clicks such as Ctrl+click", () => {
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});

    renderWithSections();

    const link2 = screen.getByRole("link", { name: "Data Collection" });
    fireEvent.click(link2, { ctrlKey: true });

    expect(scrollToSpy).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(
      document.getElementById("section-2"),
    );
  });

  it("highlights the final section when scrolled near the bottom of the page", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 1;
    });

    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      writable: true,
      value: 800,
    });
    Object.defineProperty(document.documentElement, "scrollHeight", {
      configurable: true,
      value: 2000,
    });
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      writable: true,
      value: 1180,
    });

    renderWithSections();

    const s1 = document.getElementById("section-1")!;
    const s2 = document.getElementById("section-2")!;
    const s3 = document.getElementById("section-3")!;
    vi.spyOn(s1, "getBoundingClientRect").mockReturnValue({
      top: -800,
    } as DOMRect);
    vi.spyOn(s2, "getBoundingClientRect").mockReturnValue({
      top: -200,
    } as DOMRect);
    vi.spyOn(s3, "getBoundingClientRect").mockReturnValue({
      top: 260,
    } as DOMRect);

    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });

    expect(screen.getByRole("link", { name: "User Rights" })).toHaveAttribute(
      "aria-current",
      "location",
    );
  });
});
