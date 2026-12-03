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
});
