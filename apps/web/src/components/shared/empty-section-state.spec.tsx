import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { FileText } from "lucide-react";
import { EmptySectionState } from "./empty-section-state";

describe("EmptySectionState", () => {
  it("renders title, description, and optional action slot", () => {
    render(
      <EmptySectionState
        icon={FileText}
        title="No items yet"
        description="Create your first item to get started."
        action={<button type="button">Add Item</button>}
      />,
    );

    expect(screen.getByText("No items yet")).toBeInTheDocument();
    expect(
      screen.getByText("Create your first item to get started."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add Item" }),
    ).toBeInTheDocument();
  });
});
