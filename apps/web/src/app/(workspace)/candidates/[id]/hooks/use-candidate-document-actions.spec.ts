import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useCandidateDocumentActions } from "./use-candidate-document-actions";
import {
  buildDocumentDownloadPath,
  downloadAuthenticatedFile,
} from "@/lib/api";
import { toast } from "@/lib/toast";
import type { Candidate } from "@/types";

vi.mock("@/lib/api", () => ({
  downloadAuthenticatedFile: vi.fn(),
  buildDocumentDownloadPath: vi.fn(
    (opts: { url?: string; name?: string }) =>
      `/applications/app-2/resume?filename=${encodeURIComponent(opts.name || "cv.pdf")}`,
  ),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock("@/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@/hooks/use-queries", () => ({
  useUploadCandidateDocumentMutation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useDeleteCandidateDocumentMutation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useDeleteDocumentMutation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

describe("useCandidateDocumentActions (Caller #2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockCandidate: Candidate = {
    id: "cand-2",
    organizationId: "org-1",
    name: "Tran Van B",
    email: "b@haihire.vn",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  it("Caller #2: downloadAuthenticatedFile throw 401 -> assert toast.error được gọi", async () => {
    vi.mocked(downloadAuthenticatedFile).mockRejectedValueOnce({
      response: { status: 401, data: { message: "Unauthorized" } },
    });

    const { result } = renderHook(() =>
      useCandidateDocumentActions({
        candidate: mockCandidate,
      }),
    );

    await act(async () => {
      await result.current.handleDownloadDoc(
        "https://minio.local/cv.pdf",
        "CV.pdf",
        "app-2",
      );
    });

    expect(downloadAuthenticatedFile).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalled();
  });

  it("uses buildDocumentDownloadPath without /api prefixing and passes candidateId context", async () => {
    vi.mocked(downloadAuthenticatedFile).mockResolvedValueOnce(undefined);
    vi.mocked(buildDocumentDownloadPath).mockReturnValueOnce(
      "/applications/resume/by-candidate/cand-2?key=doc.pdf&disposition=attachment&filename=CV.pdf",
    );

    const { result } = renderHook(() =>
      useCandidateDocumentActions({
        candidate: mockCandidate,
      }),
    );

    await act(async () => {
      await result.current.handleDownloadDoc(
        "/haihire-resumes/org-1/doc.pdf",
        "CV.pdf",
      );
    });

    expect(buildDocumentDownloadPath).toHaveBeenCalledWith({
      url: "/haihire-resumes/org-1/doc.pdf",
      name: "CV.pdf",
      applicationId: undefined,
      candidateId: "cand-2",
      disposition: "attachment",
    });
    expect(downloadAuthenticatedFile).toHaveBeenCalledWith(
      "/applications/resume/by-candidate/cand-2?key=doc.pdf&disposition=attachment&filename=CV.pdf",
      "CV.pdf",
    );
  });

  it("blocks download early with toast error when buildDocumentDownloadPath returns empty string", async () => {
    vi.mocked(buildDocumentDownloadPath).mockReturnValueOnce("");

    const { result } = renderHook(() =>
      useCandidateDocumentActions({
        candidate: mockCandidate,
      }),
    );

    await act(async () => {
      await result.current.handleDownloadDoc(
        "/haihire-resumes/orphan.pdf",
        "CV.pdf",
      );
    });

    expect(downloadAuthenticatedFile).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("errors.cannotDownloadDocument");
  });
});
