import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusBadge } from "./status-badge";

describe("StatusBadge", () => {
  it("renders rounded-md status badge with semantic tone styling", () => {
    render(<StatusBadge tone="success">Active</StatusBadge>);
    const badge = screen.getByText("Active");
    expect(badge.className).toContain("rounded-md");
    expect(badge.className).toContain("font-medium");
    expect(badge.className).toContain("text-emerald-700");
  });

  it("supports variant fallback when no semantic tone is passed", () => {
    render(<StatusBadge variant="secondary">Draft</StatusBadge>);
    const badge = screen.getByText("Draft");
    expect(badge.className).toContain("rounded-md");
    expect(badge).toHaveAttribute("data-variant", "secondary");
  });
});
