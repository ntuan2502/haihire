import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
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
    grantedPermissions.add("application:document_download");

    const { rerender } = render(
      <CandidateDocumentsList
        documents={sampleDocs}
        isUploading={false}
        onPreviewDoc={vi.fn()}
        onDownloadDoc={vi.fn()}
        onDeleteDoc={vi.fn()}
      />,
    );

    // Only the application-owned document shows a download button
    expect(
      screen.getAllByRole("button", { name: "common.download" }),
    ).toHaveLength(1);

    // Switch permission to candidate:document_download only -> only candidate-owned doc is downloadable
    grantedPermissions.clear();
    grantedPermissions.add("candidate:document_download");
    rerender(
      <CandidateDocumentsList
        documents={sampleDocs}
        isUploading={false}
        onPreviewDoc={vi.fn()}
        onDownloadDoc={vi.fn()}
        onDeleteDoc={vi.fn()}
      />,
    );

    expect(
      screen.getAllByRole("button", { name: "common.download" }),
    ).toHaveLength(1);
  });
});
