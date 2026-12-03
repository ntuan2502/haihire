import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { FormActionBar } from "./form-action-bar";

describe("FormActionBar component", () => {
  it("renders Cancel (outline) before Save on the right and invokes callbacks", () => {
    const onCancel = vi.fn();
    const onSubmitClick = vi.fn();

    render(
      <FormActionBar
        onCancel={onCancel}
        cancelLabel="Hủy"
        submitType="button"
        onSubmitClick={onSubmitClick}
        submitLabel="Lưu thay đổi"
      />,
    );

    const cancelBtn = screen.getByRole("button", { name: "Hủy" });
    const saveBtn = screen.getByRole("button", { name: "Lưu thay đổi" });

    expect(cancelBtn).toBeEnabled();
    expect(saveBtn).toBeEnabled();
    expect(
      cancelBtn.compareDocumentPosition(saveBtn) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fireEvent.click(cancelBtn);
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(saveBtn);
    expect(onSubmitClick).toHaveBeenCalledTimes(1);
  });

  it("disables Save button cleanly when submitDisabled is true", () => {
    render(
      <FormActionBar
        onCancel={vi.fn()}
        cancelLabel="Hủy"
        submitLabel="Lưu"
        submitDisabled
      />,
    );

    const saveBtn = screen.getByRole("button", { name: "Lưu" });
    expect(saveBtn).toBeDisabled();
    expect(saveBtn).toHaveAttribute("data-slot", "button");
  });

  it("shows unsaved changes hint when showDirtyHint and isDirty are both true", () => {
    const { rerender } = render(
      <FormActionBar
        onCancel={vi.fn()}
        submitLabel="Save"
        isDirty={false}
        showDirtyHint
      />,
    );

    expect(screen.queryByText(/Chưa lưu|Unsaved/i)).not.toBeInTheDocument();

    rerender(
      <FormActionBar
        onCancel={vi.fn()}
        submitLabel="Save"
        isDirty
        showDirtyHint
      />,
    );

    expect(screen.getByText(/Chưa lưu|Unsaved/i)).toBeInTheDocument();
  });

  it("disables both Cancel and Save buttons while submitting", () => {
    render(
      <FormActionBar
        onCancel={vi.fn()}
        cancelLabel="Cancel"
        submitLabel="Save"
        savingLabel="Saving..."
        isSubmitting
      />,
    );

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
  });
});
