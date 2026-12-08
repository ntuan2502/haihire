import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ExternalLink, Save } from "lucide-react";
import { AppButton, appButtonVariants } from "./app-button";

describe("AppButton component", () => {
  it("renders standard button with optional left-aligned aria-hidden icon", () => {
    render(<AppButton icon={Save}>Save Changes</AppButton>);

    const button = screen.getByRole("button", { name: "Save Changes" });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute("data-slot", "button");
    expect(button).not.toHaveAttribute("aria-busy");
    expect(button.className).toContain("cursor-pointer");
    expect(button.className).toContain("h-9");

    const svg = button.querySelector("svg");
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute("aria-hidden", "true");
    // Icon is rendered before text node inside the button
    expect(button.firstElementChild).toBe(svg);
  });

  it("disables button, sets aria-busy, and swaps icon to spinner when pending", () => {
    render(
      <AppButton icon={Save} pending>
        Saving
      </AppButton>,
    );

    const button = screen.getByRole("button", { name: "Saving" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");

    const spinner = button.querySelector("svg");
    expect(spinner).toBeInTheDocument();
    expect(spinner).toHaveAttribute("aria-hidden", "true");
    expect(spinner?.getAttribute("class")).toContain("animate-spin");
  });

  it("renders link-button with left-aligned icon when href is provided", () => {
    render(
      <AppButton
        href="/careers/acme"
        target="_blank"
        rel="noopener noreferrer"
        variant="outline"
        icon={ExternalLink}
      >
        Open Careers
      </AppButton>,
    );

    const link = screen.getByRole("link", { name: "Open Careers" });
    expect(link).toHaveAttribute("href", "/careers/acme");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("data-slot", "button");
    expect(link.className).toContain("cursor-pointer");

    const svg = link.querySelector("svg");
    expect(svg).toBeInTheDocument();
    expect(link.firstElementChild).toBe(svg);
  });

  it("renders disabled button fallback when href is provided with disabled", () => {
    render(
      <AppButton href="/careers/acme" disabled>
        Disabled Link
      </AppButton>,
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Disabled Link" });
    expect(button).toBeDisabled();
  });

  it("supports tone overrides and forwards native click events", () => {
    const onClick = vi.fn();
    render(
      <AppButton tone="emerald" size="sm" onClick={onClick}>
        Approve
      </AppButton>,
    );

    const button = screen.getByRole("button", { name: "Approve" });
    expect(button.className).toContain("bg-emerald-600");
    expect(button.className).toContain("h-8");

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("builds merged variant classes via appButtonVariants", () => {
    const classes = appButtonVariants({
      variant: "outline",
      size: "lg",
      tone: "amber",
    });
    expect(classes).toContain("h-10");
    expect(classes).toContain("bg-amber-700");
    expect(classes).toContain("cursor-pointer");
  });

  it("supports responsiveIconOnly without losing accessible label or title", () => {
    render(
      <AppButton icon={Save} responsiveIconOnly>
        Create Job
      </AppButton>,
    );

    const button = screen.getByRole("button", { name: "Create Job" });
    expect(button.className).toContain("w-9");
    expect(button.className).toContain("px-0");
    expect(button.className).toContain("has-[>svg]:px-0");
    expect(button).toHaveAttribute("title", "Create Job");
    const labelSpan = screen.getByText("Create Job");
    expect(labelSpan.className).toContain("sr-only");
    expect(labelSpan.className).toContain("sm:not-sr-only");
  });

  it("supports mobileLabel while preserving full accessible aria-label", () => {
    render(
      <AppButton icon={Save} mobileLabel="Save">
        Save All Changes
      </AppButton>,
    );

    const button = screen.getByRole("button", { name: "Save All Changes" });
    expect(screen.getByText("Save").className).toContain("sm:hidden");
    expect(screen.getByText("Save All Changes").className).toContain(
      "hidden sm:inline",
    );
    expect(button).toHaveAttribute("aria-label", "Save All Changes");
  });
});
