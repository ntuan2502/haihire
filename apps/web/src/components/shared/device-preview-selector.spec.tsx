import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DevicePreviewSelector } from "./device-preview-selector";

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => {
      const dict: Record<string, string> = {
        "email.previewDeviceControls": "Device Preview Controls",
        "email.previewDeviceDesktop": "Desktop",
        "email.previewDeviceTablet": "Tablet",
        "email.previewDeviceMobile": "Mobile",
      };
      return dict[key] || key;
    },
  }),
}));

describe("DevicePreviewSelector", () => {
  it("renders all 3 options by default", () => {
    const onChange = vi.fn();
    render(<DevicePreviewSelector device="desktop" onChange={onChange} />);

    expect(screen.getByRole("button", { name: "Desktop" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Tablet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mobile" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Mobile" }));
    expect(onChange).toHaveBeenCalledWith("mobile");
  });

  it("hides disallowed larger options on tablet viewports", () => {
    render(
      <DevicePreviewSelector
        device="tablet"
        allowedDevices={["tablet", "mobile"]}
        onChange={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Desktop" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tablet" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Mobile" })).toBeInTheDocument();
  });

  it("returns null when only one device option is allowed", () => {
    const { container } = render(
      <DevicePreviewSelector
        device="mobile"
        allowedDevices={["mobile"]}
        onChange={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});
