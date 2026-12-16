import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { List, CalendarDays } from "lucide-react";
import { SegmentedTabs } from "./segmented-tabs";

describe("SegmentedTabs", () => {
  it("renders single-select tabs with icons, counts, and hideLabelOnMobile", () => {
    const onChange = vi.fn();
    render(
      <SegmentedTabs
        tabs={[
          {
            id: "table",
            label: "Table",
            icon: List,
            count: 8,
            hideLabelOnMobile: true,
          },
          {
            id: "calendar",
            label: "Calendar",
            icon: CalendarDays,
            hideLabelOnMobile: true,
          },
        ]}
        activeTab="table"
        onChange={onChange}
      />,
    );

    const tableTab = screen.getByRole("tab", { name: "Table" });
    expect(tableTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("8")).toBeInTheDocument();
    expect(screen.getByText("Table").className).toContain("hidden sm:inline");

    fireEvent.click(screen.getByRole("tab", { name: "Calendar" }));
    expect(onChange).toHaveBeenCalledWith("calendar");
  });

  it("supports multiSelect mode with All tab", () => {
    const onToggleTab = vi.fn();
    const onClearAll = vi.fn();
    render(
      <SegmentedTabs
        multiSelect
        tabs={[
          { id: "ALL", label: "All", count: 10 },
          { id: "OPEN", label: "Open", count: 4 },
        ]}
        activeTabs={["OPEN"]}
        onToggleTab={onToggleTab}
        onClearAll={onClearAll}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /All/ }));
    expect(onClearAll).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Open/ }));
    expect(onToggleTab).toHaveBeenCalledWith("OPEN");
  });
});
