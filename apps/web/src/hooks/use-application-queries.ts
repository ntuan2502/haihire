"use client";

import {
  useQuery,
  useMutation,
  useQueryClient,
  type Query,
} from "@tanstack/react-query";
import { applicationsApi } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import type {
  Application,
  ApplicationNote,
  ApplicationStage,
  ApplicationStats,
  PaginatedResult,
  TimeRangeFilter,
} from "@/types";
import { keepPreviousDataForSameOrg, queryKeys } from "./query-keys";

export function useApplications(params?: {
  organizationId?: string | null;
  page?: number;
  limit?: number;
  search?: string;
  jobId?: string;
  stage?: string;
  score?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  enabled?: boolean;
}) {
  const { user } = useAuth();
  const effectiveOrgId =
    params?.organizationId !== undefined
      ? params.organizationId
      : user?.organizationId;

  return useQuery<PaginatedResult<Application>>({
    queryKey: queryKeys.paginatedApplications({
      orgId: effectiveOrgId,
      page: params?.page,
      limit: params?.limit,
      search: params?.search,
      jobId: params?.jobId,
      stage: params?.stage,
      score: params?.score,
      sortBy: params?.sortBy,
      sortOrder: params?.sortOrder,
    }),
    queryFn: () => {
      if (!effectiveOrgId) {
        return {
          data: [],
          total: 0,
          page: params?.page || 1,
          limit: params?.limit || 20,
          totalPages: 0,
        };
      }
      return applicationsApi.listPaginated({
        organizationId: effectiveOrgId,
        page: params?.page,
        limit: params?.limit,
        search: params?.search,
        jobId: params?.jobId,
        stage: params?.stage,
        score: params?.score,
        sortBy: params?.sortBy,
        sortOrder: params?.sortOrder,
      });
    },
    enabled: (params?.enabled ?? true) && Boolean(effectiveOrgId),
    placeholderData:
      keepPreviousDataForSameOrg<PaginatedResult<Application>>(effectiveOrgId),
  });
}

export function useApplicationStats(
  organizationId?: string | null,
  options?: { enabled?: boolean; timeRange?: TimeRangeFilter },
) {
  const { user } = useAuth();
  const effectiveOrgId =
    organizationId !== undefined ? organizationId : user?.organizationId;
  const timeRange = options?.timeRange;

  return useQuery<ApplicationStats>({
    queryKey: queryKeys.applicationStats(effectiveOrgId, timeRange),
    queryFn: () => {
      if (!effectiveOrgId) {
        return {
          totalApplications: 0,
          byStage: {
            APPLIED: 0,
            SCREENING: 0,
            INTERVIEW: 0,
            OFFER: 0,
            HIRED: 0,
            REJECTED: 0,
          },
          byJob: {},
        };
      }
      return applicationsApi.getStats(effectiveOrgId, timeRange);
    },
    enabled: (options?.enabled ?? true) && Boolean(effectiveOrgId),
  });
}

export function useJobApplications(
  jobId: string | null,
  organizationId?: string | null,
) {
  const { user } = useAuth();
  const effectiveOrgId =
    organizationId !== undefined ? organizationId : user?.organizationId;

  return useQuery<Application[]>({
    queryKey: queryKeys.applications(jobId, effectiveOrgId),
    queryFn: () => {
      if (!jobId) return [];
      return applicationsApi.getByJob(jobId);
    },
    enabled: Boolean(jobId && effectiveOrgId),
  });
}

export function useApplication(
  id: string | null | undefined,
  organizationId?: string | null,
  options?: {
    refetchInterval?:
      number | false | ((query: Query<Application>) => number | false);
  },
) {
  const { user } = useAuth();
  const effectiveOrgId =
    organizationId !== undefined ? organizationId : user?.organizationId;

  return useQuery<Application>({
    queryKey: queryKeys.application(id, effectiveOrgId),
    queryFn: () => {
      if (!id) throw new Error("Application ID is required");
      return applicationsApi.getById(id);
    },
    enabled: Boolean(id && effectiveOrgId),
    refetchInterval: options?.refetchInterval ?? false,
  });
}

export function useCreateApplicationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (formData: FormData) => applicationsApi.apply(formData),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["sourcing"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "nav-counts"],
        }),
      ]),
    onError: () =>
      queryClient.invalidateQueries({ queryKey: ["applications"] }),
  });
}

export function useUpdateStageMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      stage,
      stageId,
      orderIndex,
      version,
      rejectionReason,
      sendRejectionEmail,
      sendOfferEmail,
      emailTemplateId,
    }: {
      id: string;
      stage: ApplicationStage;
      stageId?: string;
      orderIndex?: number;
      version?: number;
      rejectionReason?: string;
      sendRejectionEmail?: boolean;
      sendOfferEmail?: boolean;
      emailTemplateId?: string;
    }) =>
      applicationsApi.updateStage(id, {
        stage,
        stageId,
        orderIndex,
        version,
        rejectionReason,
        sendRejectionEmail,
        sendOfferEmail,
        emailTemplateId,
      }),
    onSuccess: async (_, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({
          queryKey: ["applications", "detail", variables.id],
        }),
        queryClient.invalidateQueries({ queryKey: ["jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["sourcing"] }),
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
        queryClient.invalidateQueries({ queryKey: ["interviews"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]);
    },
    onError: () =>
      queryClient.invalidateQueries({ queryKey: ["applications"] }),
  });
}

export function useUpdateCandidateMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Parameters<typeof applicationsApi.updateCandidate>[1];
    }) => applicationsApi.updateCandidate(id, data),
    onSuccess: (_, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({
          queryKey: ["applications", "detail", variables.id],
        }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
      ]),
    onError: () =>
      queryClient.invalidateQueries({ queryKey: ["applications"] }),
  });
}

export function useUploadDocumentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      file,
      type,
    }: {
      id: string;
      file: File;
      type?: string;
    }) => applicationsApi.uploadDocument(id, file, type),
    onSuccess: (_, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({
          queryKey: ["applications", "detail", variables.id],
        }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
      ]),
    onError: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
      ]),
  });
}

export function useDeleteApplicationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => applicationsApi.delete(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["interviews"] }),
        queryClient.invalidateQueries({ queryKey: ["sourcing"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({ queryKey: ["trash"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "nav-counts"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
      ]),
  });
}

export function useDeleteDocumentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (
      args: { id: string; documentId?: string; url?: string } | string,
    ) => {
      if (typeof args === "string") {
        return applicationsApi.deleteDocument(args);
      }
      return applicationsApi.deleteDocument(args.id, {
        documentId: args.documentId,
        url: args.url,
      });
    },
    onSuccess: (_, args) => {
      const id = typeof args === "string" ? args : args.id;
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({
          queryKey: ["applications", "detail", id],
        }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
      ]);
    },
    onError: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
      ]),
  });
}

export function useApplicationNotes(
  applicationId: string | null | undefined,
  organizationId?: string | null,
) {
  const { user } = useAuth();
  const effectiveOrgId =
    organizationId !== undefined ? organizationId : user?.organizationId;

  return useQuery<ApplicationNote[]>({
    queryKey: queryKeys.applicationNotes(applicationId, effectiveOrgId),
    queryFn: () => {
      if (!applicationId) return [];
      return applicationsApi.getNotes(applicationId);
    },
    enabled: Boolean(applicationId && effectiveOrgId),
  });
}

export function useAddApplicationNoteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      applicationId,
      content,
    }: {
      applicationId: string;
      content: string;
    }) => applicationsApi.addNote(applicationId, content),
    onSuccess: (_data, variables) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["applications", "notes", variables.applicationId],
        }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
      ]),
  });
}

export function useUpdateApplicationNoteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      applicationId,
      noteId,
      content,
    }: {
      applicationId: string;
      noteId: string;
      content: string;
    }) => applicationsApi.updateNote(applicationId, noteId, content),
    onSuccess: (_data, variables) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["applications", "notes", variables.applicationId],
        }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
      ]),
  });
}

export function useDeleteApplicationNoteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      applicationId,
      noteId,
    }: {
      applicationId: string;
      noteId: string;
    }) => applicationsApi.deleteNote(applicationId, noteId),
    onSuccess: (_data, variables) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["applications", "notes", variables.applicationId],
        }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
      ]),
  });
}

export function useTriggerAiScoreMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (applicationId: string) =>
      applicationsApi.triggerAiScore(applicationId),
    onSuccess: (_data, applicationId) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({
          queryKey: ["applications", "detail", applicationId],
        }),
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
      ]),
  });
}

export function useBatchAiScoreMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ jobId, limit }: { jobId: string; limit?: number }) =>
      applicationsApi.triggerJobBatchAiScore(jobId, limit),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["applications"] }),
  });
}
