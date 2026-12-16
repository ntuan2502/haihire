import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Users } from "lucide-react";
import { SectionCard } from "./section-card";

describe("SectionCard", () => {
  it("renders title, description, icon, badge, actions, and children", () => {
    render(
      <SectionCard
        title="Pipeline Overview"
        description="Active candidates by stage"
        icon={Users}
        badge={<span>5</span>}
        actions={<button type="button">Export</button>}
      >
        <div>Body content</div>
      </SectionCard>,
    );

    expect(screen.getByText("Pipeline Overview")).toBeInTheDocument();
    expect(screen.getByText("Active candidates by stage")).toBeInTheDocument();
    expect(screen.getByText("Export")).toBeInTheDocument();
    expect(screen.getByText("Body content")).toBeInTheDocument();
  });

  it("supports uncontrolled collapse toggle", () => {
    render(
      <SectionCard title="Details" collapsible defaultCollapsed={false}>
        <div>Collapsible body</div>
      </SectionCard>,
    );

    expect(screen.getByText("Collapsible body")).toBeInTheDocument();
    const toggleBtn = screen.getByRole("button");
    fireEvent.click(toggleBtn);
    expect(screen.queryByText("Collapsible body")).not.toBeInTheDocument();
  });

  it("supports controlled collapse with keepMounted", () => {
    const onToggle = vi.fn();
    render(
      <SectionCard
        title="Notes"
        collapsible
        keepMounted
        collapsed
        onToggleCollapse={onToggle}
      >
        <div>Kept in DOM</div>
      </SectionCard>,
    );

    const body = screen.getByText("Kept in DOM").parentElement;
    expect(body).toHaveAttribute("hidden");
    fireEvent.click(screen.getByRole("button"));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("renders children directly without an extra wrapper when used as a plain card container", () => {
    render(
      <SectionCard testId="plain-card" className="flex flex-col space-y-4">
        <div data-testid="first-child">Header</div>
        <div data-testid="second-child" className="flex-1 overflow-y-auto">
          Scrollable body
        </div>
      </SectionCard>,
    );

    const card = screen.getByTestId("plain-card");
    const firstChild = screen.getByTestId("first-child");
    const secondChild = screen.getByTestId("second-child");
    expect(firstChild.parentElement).toBe(card);
    expect(secondChild.parentElement).toBe(card);
  });
});
