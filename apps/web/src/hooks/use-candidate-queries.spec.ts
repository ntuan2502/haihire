import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { candidatesApi } from "@/lib/api";
import {
  useAddCandidateNoteMutation,
  useCandidate,
  useCandidateDuplicateCheck,
  useCandidateNotes,
  useCandidates,
  useCreateCandidateMutation,
  useDebouncedCandidateDuplicateCheck,
  useDeleteCandidateDocumentMutation,
  useDeleteCandidateMutation,
  useDeleteCandidateNoteMutation,
  useParseCandidateCvMutation,
  useUpdateCandidateDetailsMutation,
  useUpdateCandidateNoteMutation,
  useUploadCandidateDocumentMutation,
} from "./use-candidate-queries";

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({ user: { id: "usr-1", organizationId: "org-1" } }),
}));

vi.mock("./use-has-permission", () => ({
  useHasPermission: () => true,
}));

vi.mock("@/lib/api", () => ({
  candidatesApi: {
    listPaginated: vi.fn(),
    getById: vi.fn(),
    checkDuplicates: vi.fn(),
    create: vi.fn(),
    parseCv: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    uploadDocument: vi.fn(),
    deleteDocument: vi.fn(),
    getNotes: vi.fn(),
    addNote: vi.fn(),
    updateNote: vi.fn(),
    deleteNote: vi.fn(),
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

describe("use-candidate-queries", () => {
  it("loads candidate list, detail, notes, and duplicate checks", async () => {
    vi.mocked(candidatesApi.listPaginated).mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
    } as never);
    vi.mocked(candidatesApi.getById).mockResolvedValue({
      id: "cand-1",
    } as never);
    vi.mocked(candidatesApi.getNotes).mockResolvedValue([] as never);
    vi.mocked(candidatesApi.checkDuplicates).mockResolvedValue({
      hasDuplicate: false,
      matches: [],
    } as never);

    const { wrapper } = createWrapper();
    const listHook = renderHook(() => useCandidates("org-1", { page: 1 }), {
      wrapper,
    });
    const detailHook = renderHook(() => useCandidate("cand-1"), { wrapper });
    const notesHook = renderHook(() => useCandidateNotes("cand-1"), {
      wrapper,
    });
    const dupHook = renderHook(
      () => useCandidateDuplicateCheck({ email: "alice@example.com" }),
      { wrapper },
    );

    await waitFor(() => expect(listHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(detailHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(notesHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(dupHook.result.current.isSuccess).toBe(true));
    expect(candidatesApi.checkDuplicates).toHaveBeenCalledWith({
      email: "alice@example.com",
    });

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const debounced = renderHook(
      () =>
        useDebouncedCandidateDuplicateCheck({
          phone: "0901234567",
          delayMs: 100,
        }),
      { wrapper },
    );
    act(() => {
      vi.advanceTimersByTime(150);
    });
    vi.useRealTimers();
    expect(debounced.result.current).toBeDefined();
  });

  it("handles candidate CRUD, documents, and notes mutations with cache invalidation", async () => {
    vi.mocked(candidatesApi.create).mockResolvedValue({
      id: "cand-1",
    } as never);
    vi.mocked(candidatesApi.parseCv).mockResolvedValue({
      fields: {
        firstName: "An",
        lastName: "Nguyen",
        displayName: null,
        email: "an@example.com",
        phone: null,
        gender: null,
        dateOfBirth: null,
      },
      extractedFieldCount: 3,
      provider: "GEMINI",
      modelId: "gemini-4-hydrogen",
      usedPdfAttachment: true,
    } as never);
    vi.mocked(candidatesApi.update).mockResolvedValue({
      id: "cand-1",
    } as never);
    vi.mocked(candidatesApi.delete).mockResolvedValue({} as never);
    vi.mocked(candidatesApi.uploadDocument).mockResolvedValue({
      id: "d-1",
    } as never);
    vi.mocked(candidatesApi.deleteDocument).mockResolvedValue({} as never);
    vi.mocked(candidatesApi.addNote).mockResolvedValue({ id: "n-1" } as never);
    vi.mocked(candidatesApi.updateNote).mockResolvedValue({
      id: "n-1",
    } as never);
    vi.mocked(candidatesApi.deleteNote).mockResolvedValue({} as never);

    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const createMut = renderHook(() => useCreateCandidateMutation(), {
      wrapper,
    });
    const parseCvMut = renderHook(() => useParseCandidateCvMutation(), {
      wrapper,
    });
    const updateMut = renderHook(() => useUpdateCandidateDetailsMutation(), {
      wrapper,
    });
    const delMut = renderHook(() => useDeleteCandidateMutation(), { wrapper });
    const uploadDocMut = renderHook(
      () => useUploadCandidateDocumentMutation(),
      {
        wrapper,
      },
    );
    const delDocMut = renderHook(() => useDeleteCandidateDocumentMutation(), {
      wrapper,
    });
    const addNoteMut = renderHook(() => useAddCandidateNoteMutation(), {
      wrapper,
    });
    const updNoteMut = renderHook(() => useUpdateCandidateNoteMutation(), {
      wrapper,
    });
    const delNoteMut = renderHook(() => useDeleteCandidateNoteMutation(), {
      wrapper,
    });

    await act(async () => {
      await createMut.result.current.mutateAsync(new FormData());
      await parseCvMut.result.current.mutateAsync(
        new File(["%PDF"], "cv.pdf", { type: "application/pdf" }),
      );
      await updateMut.result.current.mutateAsync({
        id: "cand-1",
        data: { firstName: "Edited" } as never,
      });
      await delMut.result.current.mutateAsync("cand-1");
      await uploadDocMut.result.current.mutateAsync({
        id: "cand-1",
        file: new File(["%PDF"], "doc.pdf"),
      });
      await delDocMut.result.current.mutateAsync({
        id: "cand-1",
        documentId: "d-1",
      });
      await addNoteMut.result.current.mutateAsync({
        candidateId: "cand-1",
        content: "Solid",
      });
      await updNoteMut.result.current.mutateAsync({
        candidateId: "cand-1",
        noteId: "n-1",
        content: "Very solid",
      });
      await delNoteMut.result.current.mutateAsync({
        candidateId: "cand-1",
        noteId: "n-1",
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["candidates"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["trash"] });
    expect(candidatesApi.parseCv).toHaveBeenCalledTimes(1);
  });
});
