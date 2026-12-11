import { useEffect } from "react";
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { CandidateDocument } from "@/types";
import { DocumentPreviewModal } from "./document-preview-modal";

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    locale: "en",
    setLocale: vi.fn(),
    isReady: true,
    t: (key: string) => key,
  }),
}));

vi.mock("@/i18n/optional", () => ({
  useOptionalI18n: () => ({
    locale: "en",
    setLocale: vi.fn(),
    isReady: true,
    t: (key: string) => key,
  }),
}));

vi.mock("@/components/shared/authenticated-document-viewer", () => ({
  AuthenticatedDocumentViewer: ({
    onPreviewSrcChange,
  }: {
    onPreviewSrcChange?: (src: string | null) => void;
  }) => {
    useEffect(() => {
      onPreviewSrcChange?.("blob:https://example.com/resume.pdf");
    }, [onPreviewSrcChange]);

    return <div data-testid="authenticated-viewer" />;
  },
}));

const sampleDoc: CandidateDocument = {
  id: "doc-1",
  name: "Nguyen_Van_A_CV.pdf",
  url: "resumes/doc-1.pdf",
  type: "RESUME",
  createdAt: "2026-12-01T00:00:00.000Z",
};

describe("DocumentPreviewModal mobile actions", () => {
  it("groups Open in new tab, Download, and Maximize/Restore into the mobile overflow menu while preserving close button and desktop actions", async () => {
    const onDownload = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <DocumentPreviewModal
        isOpen={true}
        onClose={onClose}
        document={sampleDoc}
        appId="app-1"
        onDownload={onDownload}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: "candidates.openInNewTab" }),
      ).toHaveAttribute("href", "blob:https://example.com/resume.pdf");
    });

    const desktopDownload = screen.getByRole("button", {
      name: "common.download",
    });
    expect(desktopDownload.parentElement?.parentElement).toHaveClass(
      "hidden",
      "sm:flex",
    );

    const standaloneMaximize = screen.getByRole("button", {
      name: "common.maximize",
    });
    expect(standaloneMaximize).toHaveClass("hidden", "sm:inline-flex");

    expect(
      screen.getByRole("button", { name: "common.close" }),
    ).toBeInTheDocument();

    const mobileTrigger = screen.getByRole("button", {
      name: "common.actions",
    });
    expect(mobileTrigger).toHaveClass("sm:hidden");

    fireEvent.pointerDown(mobileTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(mobileTrigger);

    const newTabItem = screen.getByRole("menuitem", {
      name: "candidates.openInNewTab",
    });
    expect(newTabItem).toHaveAttribute(
      "href",
      "blob:https://example.com/resume.pdf",
    );
    expect(newTabItem).toHaveAttribute("target", "_blank");
    expect(newTabItem).toHaveAttribute("rel", "noopener noreferrer");

    fireEvent.click(screen.getByRole("menuitem", { name: "common.download" }));
    await waitFor(() => {
      expect(onDownload).toHaveBeenCalledWith(
        "resumes/doc-1.pdf",
        "Nguyen_Van_A_CV.pdf",
        "app-1",
      );
    });

    fireEvent.pointerDown(mobileTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(mobileTrigger);
    fireEvent.click(screen.getByRole("menuitem", { name: "common.maximize" }));
    expect(screen.getByRole("dialog")).toHaveClass("w-screen", "h-dvh");

    fireEvent.pointerDown(mobileTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(mobileTrigger);
    expect(
      screen.getByRole("menuitem", { name: "common.restore" }),
    ).toBeInTheDocument();
  });
});
