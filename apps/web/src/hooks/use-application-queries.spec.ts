import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { applicationsApi } from "@/lib/api";
import {
  useAddApplicationNoteMutation,
  useApplication,
  useApplicationStats,
  useApplications,
  useBatchAiScoreMutation,
  useCreateApplicationMutation,
  useDeleteApplicationMutation,
  useDeleteApplicationNoteMutation,
  useDeleteDocumentMutation,
  useJobApplications,
  useTriggerAiScoreMutation,
  useUpdateApplicationNoteMutation,
  useUpdateCandidateMutation,
  useUpdateStageMutation,
  useUploadDocumentMutation,
} from "./use-application-queries";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: { id: "usr-1", organizationId: "org-1" } }),
}));

vi.mock("@/lib/api", () => ({
  applicationsApi: {
    listPaginated: vi.fn(),
    getStats: vi.fn(),
    getByJob: vi.fn(),
    getById: vi.fn(),
    apply: vi.fn(),
    updateStage: vi.fn(),
    updateCandidate: vi.fn(),
    uploadDocument: vi.fn(),
    delete: vi.fn(),
    deleteDocument: vi.fn(),
    addNote: vi.fn(),
    updateNote: vi.fn(),
    deleteNote: vi.fn(),
    triggerAiScore: vi.fn(),
    triggerJobBatchAiScore: vi.fn(),
  },
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return {
    queryClient,
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        QueryClientProvider,
        { client: queryClient },
        children,
      ),
  };
}

describe("use-application-queries", () => {
  it("loads paginated applications, stats, job applications, and single application", async () => {
    vi.mocked(applicationsApi.listPaginated).mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
    } as never);
    vi.mocked(applicationsApi.getStats).mockResolvedValue({
      byJob: {},
    } as never);
    vi.mocked(applicationsApi.getByJob).mockResolvedValue([] as never);
    vi.mocked(applicationsApi.getById).mockResolvedValue({
      id: "app-1",
    } as never);

    const { wrapper } = createWrapper();
    const listHook = renderHook(() => useApplications({ page: 1 }), {
      wrapper,
    });
    const statsHook = renderHook(() => useApplicationStats(), { wrapper });
    const byJobHook = renderHook(() => useJobApplications("job-1"), {
      wrapper,
    });
    const detailHook = renderHook(() => useApplication("app-1"), { wrapper });

    await waitFor(() => expect(listHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(statsHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(byJobHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(detailHook.result.current.isSuccess).toBe(true));
  });

  it("handles stage transition, candidate patch, document CRUD, notes CRUD, AI score, and deletion", async () => {
    vi.mocked(applicationsApi.apply).mockResolvedValue({
      id: "app-1",
    } as never);
    vi.mocked(applicationsApi.updateStage).mockResolvedValue({
      id: "app-1",
    } as never);
    vi.mocked(applicationsApi.updateCandidate).mockResolvedValue({
      id: "app-1",
    } as never);
    vi.mocked(applicationsApi.uploadDocument).mockResolvedValue({
      id: "doc-1",
    } as never);
    vi.mocked(applicationsApi.deleteDocument).mockResolvedValue({} as never);
    vi.mocked(applicationsApi.delete).mockResolvedValue({} as never);
    vi.mocked(applicationsApi.addNote).mockResolvedValue({
      id: "n-1",
    } as never);
    vi.mocked(applicationsApi.updateNote).mockResolvedValue({
      id: "n-1",
    } as never);
    vi.mocked(applicationsApi.deleteNote).mockResolvedValue({} as never);
    vi.mocked(applicationsApi.triggerAiScore).mockResolvedValue({
      queued: true,
    } as never);
    vi.mocked(applicationsApi.triggerJobBatchAiScore).mockResolvedValue({
      queued: 3,
    } as never);

    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const createMut = renderHook(() => useCreateApplicationMutation(), {
      wrapper,
    });
    const stageMut = renderHook(() => useUpdateStageMutation(), { wrapper });
    const patchMut = renderHook(() => useUpdateCandidateMutation(), {
      wrapper,
    });
    const uploadDocMut = renderHook(() => useUploadDocumentMutation(), {
      wrapper,
    });
    const delDocMut = renderHook(() => useDeleteDocumentMutation(), {
      wrapper,
    });
    const delAppMut = renderHook(() => useDeleteApplicationMutation(), {
      wrapper,
    });
    const addNoteMut = renderHook(() => useAddApplicationNoteMutation(), {
      wrapper,
    });
    const updNoteMut = renderHook(() => useUpdateApplicationNoteMutation(), {
      wrapper,
    });
    const delNoteMut = renderHook(() => useDeleteApplicationNoteMutation(), {
      wrapper,
    });
    const aiMut = renderHook(() => useTriggerAiScoreMutation(), { wrapper });
    const batchAiMut = renderHook(() => useBatchAiScoreMutation(), { wrapper });

    await act(async () => {
      await createMut.result.current.mutateAsync(new FormData());
      await stageMut.result.current.mutateAsync({
        id: "app-1",
        stage: "SCREENING",
      });
      await patchMut.result.current.mutateAsync({
        id: "app-1",
        data: { firstName: "Updated" } as never,
      });
      await uploadDocMut.result.current.mutateAsync({
        id: "app-1",
        file: new File(["%PDF"], "cv.pdf"),
        type: "Resume",
      });
      await delDocMut.result.current.mutateAsync("app-1");
      await delDocMut.result.current.mutateAsync({
        id: "app-1",
        documentId: "doc-1",
      });
      await delAppMut.result.current.mutateAsync("app-1");
      await addNoteMut.result.current.mutateAsync({
        applicationId: "app-1",
        content: "Great profile",
      });
      await updNoteMut.result.current.mutateAsync({
        applicationId: "app-1",
        noteId: "n-1",
        content: "Edited",
      });
      await delNoteMut.result.current.mutateAsync({
        applicationId: "app-1",
        noteId: "n-1",
      });
      await aiMut.result.current.mutateAsync("app-1");
      await batchAiMut.result.current.mutateAsync({
        jobId: "job-1",
        limit: 10,
      });
    });

    expect(applicationsApi.deleteDocument).toHaveBeenNthCalledWith(1, "app-1");
    expect(applicationsApi.deleteDocument).toHaveBeenNthCalledWith(2, "app-1", {
      documentId: "doc-1",
      url: undefined,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["applications"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["trash"] });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["applications", "detail", "app-1"],
    });
  });
});
