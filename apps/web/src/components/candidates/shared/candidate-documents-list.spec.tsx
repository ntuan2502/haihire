import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CandidateDocumentsList } from "./candidate-documents-list";
import type { CandidateDocument } from "@/types";

const grantedPermissions = new Set<string>();

vi.mock("@/hooks/use-has-permission", () => ({
  useHasPermission: (permission: string) => grantedPermissions.has(permission),
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

const sampleDocs: CandidateDocument[] = [
  {
    id: "cand-doc-1",
    name: "Candidate Profile.pdf",
    url: "resumes/cand-profile.pdf",
    type: "RESUME",
    createdAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "app-doc-1",
    name: "Application CV.pdf",
    url: "resumes/app-cv.pdf",
    type: "RESUME",
    sourceApplicationId: "app-99",
    createdAt: "2026-11-02T00:00:00.000Z",
  },
];

describe("CandidateDocumentsList download permissions", () => {
  beforeEach(() => {
    grantedPermissions.clear();
  });

  it("gates application-owned documents with application:document_download and candidate-owned documents with candidate:document_download", () => {
    const onDownloadDoc = vi.fn();
    grantedPermissions.add("application:document_download");

    const { rerender } = render(
      <CandidateDocumentsList
        documents={sampleDocs}
        isUploading={false}
        onPreviewDoc={vi.fn()}
        onDownloadDoc={onDownloadDoc}
        onDeleteDoc={vi.fn()}
      />,
    );

    const appDownloadButtons = screen.getAllByRole("button", {
      name: "common.download",
    });
    expect(appDownloadButtons).toHaveLength(1);
    fireEvent.click(appDownloadButtons[0]);
    expect(onDownloadDoc).toHaveBeenLastCalledWith(
      "resumes/app-cv.pdf",
      "Application CV.pdf",
      "app-99",
    );

    // Switch permission to candidate:document_download only -> only candidate-owned doc is downloadable
    grantedPermissions.clear();
    grantedPermissions.add("candidate:document_download");
    rerender(
      <CandidateDocumentsList
        documents={sampleDocs}
        isUploading={false}
        onPreviewDoc={vi.fn()}
        onDownloadDoc={onDownloadDoc}
        onDeleteDoc={vi.fn()}
      />,
    );

    const candDownloadButtons = screen.getAllByRole("button", {
      name: "common.download",
    });
    expect(candDownloadButtons).toHaveLength(1);
    fireEvent.click(candDownloadButtons[0]);
    expect(onDownloadDoc).toHaveBeenLastCalledWith(
      "resumes/cand-profile.pdf",
      "Candidate Profile.pdf",
      undefined,
    );
    expect(onDownloadDoc).toHaveBeenCalledTimes(2);
  });

  it("exposes preview, download, and delete inside the mobile overflow menu per permissions and renders responsiveIconOnly upload CTA", () => {
    const onPreviewDoc = vi.fn();
    const onDownloadDoc = vi.fn();
    const onDeleteDoc = vi.fn();
    grantedPermissions.add("candidate:document_upload");
    grantedPermissions.add("candidate:document_download");
    grantedPermissions.add("candidate:document_delete");

    render(
      <CandidateDocumentsList
        documents={sampleDocs}
        isUploading={false}
        onPreviewDoc={onPreviewDoc}
        onDownloadDoc={onDownloadDoc}
        onDeleteDoc={onDeleteDoc}
      />,
    );

    const uploadBtn = screen.getByRole("button", {
      name: "candidates.uploadDoc",
    });
    expect(uploadBtn).toHaveClass("w-8", "sm:w-auto");

    const candTrigger = screen.getByRole("button", {
      name: "common.actions: Candidate Profile.pdf",
    });
    expect(candTrigger.className).toContain("sm:hidden");

    fireEvent.pointerDown(candTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(candTrigger);

    fireEvent.click(screen.getByRole("menuitem", { name: "common.preview" }));
    expect(onPreviewDoc).toHaveBeenCalledWith(sampleDocs[0]);

    fireEvent.pointerDown(candTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(candTrigger);
    fireEvent.click(screen.getByRole("menuitem", { name: "common.download" }));
    expect(onDownloadDoc).toHaveBeenCalledWith(
      "resumes/cand-profile.pdf",
      "Candidate Profile.pdf",
      undefined,
    );

    fireEvent.pointerDown(candTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(candTrigger);
    fireEvent.click(screen.getByRole("menuitem", { name: "common.delete" }));
    expect(onDeleteDoc).toHaveBeenCalledWith(sampleDocs[0]);

    // Application-owned doc should hide preview, download, and delete without application:document_* permissions
    const appTrigger = screen.queryByRole("button", {
      name: "common.actions: Application CV.pdf",
    });
    expect(appTrigger).not.toBeInTheDocument();
  });

  it("gates application-owned document delete with application:document_delete", () => {
    const onDeleteDoc = vi.fn();
    grantedPermissions.add("application:document_delete");

    render(
      <CandidateDocumentsList
        documents={sampleDocs}
        isUploading={false}
        onPreviewDoc={vi.fn()}
        onDownloadDoc={vi.fn()}
        onDeleteDoc={onDeleteDoc}
      />,
    );

    const deleteButtons = screen.getAllByRole("button", {
      name: "common.delete",
    });
    expect(deleteButtons).toHaveLength(1);
    fireEvent.click(deleteButtons[0]);
    expect(onDeleteDoc).toHaveBeenCalledWith(sampleDocs[1]);
  });
});
