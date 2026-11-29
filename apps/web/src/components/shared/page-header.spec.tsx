import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Settings } from "lucide-react";
import { PageHeader } from "./page-header";

describe("PageHeader component", () => {
  it("renders title, icon box, subtitle, badge, actions, and optional divider", () => {
    const { container } = render(
      <PageHeader
        title="Workspace Settings"
        subtitle="Manage your organization configuration"
        badge="Admin"
        icon={Settings}
        bordered
        actions={<button type="button">Save Changes</button>}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Workspace Settings" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Manage your organization configuration"),
    ).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Save Changes" }),
    ).toBeInTheDocument();
    expect(
      container.querySelector("svg[aria-hidden='true']"),
    ).toBeInTheDocument();

    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveAttribute("data-bordered", "true");
  });

  it("renders clean header without divider or icon when optional props are omitted", () => {
    const { container } = render(<PageHeader title="Simple Page" />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Simple Page" }),
    ).toBeInTheDocument();

    const root = container.firstElementChild as HTMLElement;
    expect(root).not.toHaveAttribute("data-bordered");
    expect(container.querySelector("svg")).not.toBeInTheDocument();
  });

  it("renders compact list header with heading, numeric badge, and action slot", () => {
    render(
      <PageHeader
        title="Jobs"
        badge={42}
        actions={<button type="button">Create Job</button>}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Jobs" }),
    ).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create Job" }),
    ).toBeInTheDocument();
  });
});
