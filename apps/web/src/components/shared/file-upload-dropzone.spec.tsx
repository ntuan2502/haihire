import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { FileUploadDropzone } from "./file-upload-dropzone";

describe("FileUploadDropzone", () => {
  it("renders centered empty dropzone and wrapped selected card with matching min-height", () => {
    const fileInputRef = createRef<HTMLInputElement>();
    const onRemove = vi.fn();

    const { rerender } = render(
      <FileUploadDropzone
        id="test-dropzone"
        fileInputRef={fileInputRef}
        accept=".pdf"
        selectedFile={null}
        isDragging={false}
        emptyTitle="Drop CV here"
        emptyHint="PDF up to 10 MB"
        selectedMeta={null}
        inputAriaLabel="Upload CV"
        removeAriaLabel="Remove file"
        inputTestId="dropzone-input"
        removeTestId="dropzone-remove"
        onFileChange={vi.fn()}
        onDragOver={vi.fn()}
        onDrop={vi.fn()}
        onRemoveFile={onRemove}
      />,
    );

    expect(screen.getByText("Drop CV here")).toBeTruthy();
    expect(screen.getByText("PDF up to 10 MB")).toBeTruthy();
    const label = screen.getByText("Drop CV here").closest("label");
    expect(label?.getAttribute("for")).toBe("test-dropzone");
    expect(label?.className).toContain("min-h-40");
    expect(label?.className).toContain("text-center");

    const input = screen.getByTestId("dropzone-input") as HTMLInputElement;
    expect(input.getAttribute("accept")).toBe(".pdf");

    const longName =
      "Nguyen_Anh_Tuan_Senior_Fullstack_Engineer_Resume_Final_2026_v12.pdf";
    const file = new File(["content"], longName, { type: "application/pdf" });
    rerender(
      <FileUploadDropzone
        id="test-dropzone"
        fileInputRef={fileInputRef}
        accept=".pdf"
        selectedFile={file}
        isDragging={true}
        emptyTitle="Drop CV here"
        emptyHint="PDF up to 10 MB"
        selectedMeta="12 KB"
        inputAriaLabel="Upload CV"
        removeAriaLabel="Remove file"
        inputTestId="dropzone-input"
        removeTestId="dropzone-remove"
        onFileChange={vi.fn()}
        onDragOver={vi.fn()}
        onDrop={vi.fn()}
        onRemoveFile={onRemove}
        selectedFooter={<div data-testid="dropzone-footer">Actions</div>}
      />,
    );

    const fileNameEl = screen.getByText(longName);
    expect(fileNameEl.className).not.toContain("truncate");
    expect(fileNameEl.className).toContain("break-words");
    const selectedCard = fileNameEl.closest("div.min-h-40");
    expect(selectedCard).toBeTruthy();
    expect(selectedCard?.className).toContain("peer-focus-visible:ring-2");
    expect(selectedCard?.className).toContain(
      "peer-focus-visible:border-primary",
    );
    expect(screen.getByText("12 KB")).toBeTruthy();
    expect(screen.getByTestId("dropzone-footer")).toBeTruthy();

    fireEvent.click(screen.getByTestId("dropzone-remove"));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("disables remove button when removeDisabled is true", () => {
    const fileInputRef = createRef<HTMLInputElement>();
    const file = new File(["a,b"], "candidates.csv", { type: "text/csv" });

    render(
      <FileUploadDropzone
        id="csv-dropzone"
        fileInputRef={fileInputRef}
        accept=".csv"
        selectedFile={file}
        emptyTitle="Drop CSV"
        emptyHint="CSV up to 25 MB"
        selectedMeta="1 row · 3 B"
        inputAriaLabel="Upload CSV"
        removeAriaLabel="Remove CSV"
        removeDisabled={true}
        removeTestId="csv-remove"
        onFileChange={vi.fn()}
        onDragOver={vi.fn()}
        onDrop={vi.fn()}
        onRemoveFile={vi.fn()}
      />,
    );

    expect(
      (screen.getByTestId("csv-remove") as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
