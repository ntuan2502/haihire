import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Pencil, Trash2, ExternalLink } from "lucide-react";
import { MobileOverflowMenu } from "./mobile-overflow-menu";

vi.mock("@/i18n/optional", () => ({
  useOptionalI18n: () => ({
    locale: "en",
    setLocale: vi.fn(),
    isReady: true,
    t: (key: string) => key,
  }),
}));

function openDropdown(trigger: HTMLElement) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.click(trigger);
}

describe("MobileOverflowMenu component", () => {
  it("renders nothing when actions list is empty", () => {
    const { container } = render(<MobileOverflowMenu actions={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("opens dropdown, renders items/links, and invokes callbacks cleanly", () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();

    render(
      <MobileOverflowMenu
        size="sm"
        actions={[
          {
            id: "edit",
            label: "Edit Candidate",
            icon: Pencil,
            onSelect: onEdit,
          },
          {
            id: "open",
            label: "Open Full Page",
            icon: ExternalLink,
            href: "/candidates/c-1",
          },
          {
            id: "delete",
            label: "Delete Candidate",
            icon: Trash2,
            destructive: true,
            disabled: true,
            onSelect: onDelete,
          },
        ]}
      />,
    );

    const trigger = screen.getByRole("button", { name: "common.actions" });
    expect(trigger.className).toContain("sm:hidden");
    expect(trigger).toHaveAttribute("data-size", "icon-sm");

    openDropdown(trigger);

    const editItem = screen.getByRole("menuitem", { name: "Edit Candidate" });
    fireEvent.click(editItem);
    expect(onEdit).toHaveBeenCalledTimes(1);

    openDropdown(trigger);
    const linkItem = screen.getByRole("menuitem", { name: "Open Full Page" });
    expect(linkItem).toHaveAttribute("href", "/candidates/c-1");

    const deleteItem = screen.getByRole("menuitem", {
      name: "Delete Candidate",
    });
    expect(deleteItem).toHaveAttribute("data-variant", "destructive");
    expect(deleteItem).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(deleteItem);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("omits sm:hidden when visibility is always", () => {
    render(
      <MobileOverflowMenu
        visibility="always"
        actions={[{ id: "act", label: "Resend", onSelect: vi.fn() }]}
      />,
    );

    const trigger = screen.getByRole("button", { name: "common.actions" });
    expect(trigger.className).not.toContain("sm:hidden");
  });
});
