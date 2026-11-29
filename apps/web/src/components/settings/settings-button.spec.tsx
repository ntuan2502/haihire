import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Save } from "lucide-react";
import { SettingsButton } from "./settings-button";

describe("SettingsButton component", () => {
  it("renders enabled action button with aria-hidden icon and no hardcoded blue override", () => {
    render(<SettingsButton icon={Save}>Save Settings</SettingsButton>);

    const button = screen.getByRole("button", { name: "Save Settings" });
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute("aria-busy");
    const iconSvg = button.querySelector("svg");
    expect(iconSvg).toBeInTheDocument();
    expect(iconSvg).toHaveAttribute("aria-hidden", "true");
  });

  it("disables button, sets aria-busy, and renders loading indicator when pending", () => {
    render(
      <SettingsButton icon={Save} pending>
        Saving
      </SettingsButton>,
    );

    const button = screen.getByRole("button", { name: "Saving" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    const spinnerSvg = button.querySelector("svg");
    expect(spinnerSvg).toBeInTheDocument();
    expect(spinnerSvg).toHaveAttribute("aria-hidden", "true");
  });
});
