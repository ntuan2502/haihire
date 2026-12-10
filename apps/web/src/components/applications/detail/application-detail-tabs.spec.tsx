import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ApplicationDetailTabs } from "./application-detail-tabs";

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

describe("ApplicationDetailTabs", () => {
  it("exposes WAI-ARIA tablist/tab semantics and supports horizontal arrow-key navigation", () => {
    const onSelectTab = vi.fn();

    render(
      <ApplicationDetailTabs
        activeTab="overview"
        onSelectTab={onSelectTab}
        formEntriesCount={4}
        interviewsCount={2}
        documentsCount={1}
        notesCount={3}
        idPrefix="pipeline-candidate"
      />,
    );

    const tablist = screen.getByRole("tablist");
    expect(tablist).toBeInTheDocument();

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(7);
    expect(tabs[2]).toHaveTextContent("4");
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveAttribute("tabindex", "0");
    expect(tabs[0]).toHaveAttribute(
      "aria-controls",
      "pipeline-candidate-tabpanel-overview",
    );
    expect(tabs[0]).not.toHaveAttribute("aria-current");
    expect(tabs[0]).not.toHaveAttribute("aria-pressed");
    expect(tabs[1]).toHaveAttribute("aria-selected", "false");
    expect(tabs[1]).toHaveAttribute("tabindex", "-1");

    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    expect(onSelectTab).toHaveBeenCalledWith("ai-evaluation");
    expect(tabs[1]).toHaveFocus();

    fireEvent.keyDown(tabs[0], { key: "End" });
    expect(onSelectTab).toHaveBeenCalledWith("timeline");
    expect(tabs[6]).toHaveFocus();
  });

  it("exposes horizontal scroll controls when tablist overflows", () => {
    render(
      <ApplicationDetailTabs
        activeTab="overview"
        onSelectTab={vi.fn()}
        interviewsCount={1}
        documentsCount={1}
        notesCount={1}
      />,
    );

    const tablist = screen.getByRole("tablist") as HTMLDivElement;
    const scrollByMock = vi.fn();
    tablist.scrollBy = scrollByMock;

    Object.defineProperty(tablist, "clientWidth", {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(tablist, "scrollWidth", {
      configurable: true,
      value: 600,
    });
    Object.defineProperty(tablist, "scrollLeft", {
      configurable: true,
      value: 50,
    });

    fireEvent.scroll(tablist);

    const buttons = document.querySelectorAll('button[aria-hidden="true"]');
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);
    expect(scrollByMock).toHaveBeenCalledWith({
      left: -180,
      behavior: "smooth",
    });
    expect(scrollByMock).toHaveBeenCalledWith({
      left: 180,
      behavior: "smooth",
    });
  });
});
