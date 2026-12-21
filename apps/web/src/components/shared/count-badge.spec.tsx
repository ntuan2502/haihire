import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { CountBadge } from "./count-badge";

describe("CountBadge", () => {
  it("renders rounded-full tabular-nums pill with count", () => {
    render(<CountBadge count={12} />);
    const el = screen.getByText("12");
    expect(el.className).toContain("rounded-full");
    expect(el.className).toContain("tabular-nums");
    expect(el.className).toContain("bg-secondary");
  });

  it("caps numeric count using max prop", () => {
    render(<CountBadge count={120} max={99} tone="danger" size="sm" />);
    const el = screen.getByText("99+");
    expect(el.className).toContain("bg-destructive");
    expect(el.className).toContain("h-5");
  });

  it("renders string counts without capping", () => {
    render(<CountBadge count="3/5" tone="primary" />);
    const el = screen.getByText("3/5");
    expect(el.className).toContain("bg-primary/10");
  });
});
