"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { JOB_PICKER_PAGE_LIMIT } from "@haihire/shared";
import { jobsApi } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import type {
  Job,
  PaginatedResult,
  PipelineStageItem,
  UpsertPipelineStagesSchema,
} from "@/types";
import { keepPreviousDataForSameOrg, queryKeys } from "./query-keys";

export function useJobs(
  organizationId?: string | null,
  options?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    department?: string;
    type?: string;
    experienceLevel?: string;
    workplace?: string;
    sortBy?: string;
    sortOrder?: string;
    organizationSlug?: string | null;
    enabled?: boolean;
  },
) {
  const { user } = useAuth();
  const effectiveOrgId =
    organizationId !== undefined ? organizationId : user?.organizationId;

  return useQuery<PaginatedResult<Job>>({
    queryKey: queryKeys.jobs(effectiveOrgId, {
      page: options?.page,
      limit: options?.limit,
      search: options?.search,
      status: options?.status,
      department: options?.department,
      type: options?.type,
      experienceLevel: options?.experienceLevel,
      workplace: options?.workplace,
      sortBy: options?.sortBy,
      sortOrder: options?.sortOrder,
      organizationSlug: options?.organizationSlug,
    }),
    queryFn: async () => {
      if (!effectiveOrgId && !options?.organizationSlug) {
        return {
          data: [],
          total: 0,
          page: 1,
          limit: options?.limit || 15,
          totalPages: 0,
        };
      }
      return jobsApi.getAll({
        organizationId: effectiveOrgId,
        organizationSlug: options?.organizationSlug,
        page: options?.page,
        limit: options?.limit,
        search: options?.search,
        status: options?.status,
        department: options?.department,
        type: options?.type,
        experienceLevel: options?.experienceLevel,
        workplace: options?.workplace,
        sortBy: options?.sortBy,
        sortOrder: options?.sortOrder,
      });
    },
    enabled:
      (options?.enabled ?? true) &&
      Boolean(effectiveOrgId || options?.organizationSlug),
    placeholderData: keepPreviousDataForSameOrg<PaginatedResult<Job>>(
      effectiveOrgId ?? null,
    ),
  });
}

const MAX_JOB_PICKER_PAGES = 100;

async function fetchAllJobPages(
  fetchPage: (page: number, limit: number) => Promise<PaginatedResult<Job>>,
): Promise<Job[]> {
  const items: Job[] = [];
  let page = 1;
  while (page <= MAX_JOB_PICKER_PAGES) {
    const res = await fetchPage(page, JOB_PICKER_PAGE_LIMIT);
    const batch = res.data ?? [];
    items.push(...batch);
    const totalPages = res.totalPages ?? 1;
    if (page >= totalPages || batch.length === 0) {
      break;
    }
    page += 1;
  }
  return items;
}

export function useAllJobs(
  organizationId?: string | null,
  options?: { enabled?: boolean },
) {
  const { user } = useAuth();
  const effectiveOrgId =
    organizationId !== undefined ? organizationId : user?.organizationId;

  return useQuery<Job[]>({
    queryKey: queryKeys.allJobs(effectiveOrgId),
    queryFn: async () => {
      if (!effectiveOrgId) return [];
      return fetchAllJobPages((page, limit) =>
        jobsApi.getAll({
          organizationId: effectiveOrgId,
          page,
          limit,
        }),
      );
    },
    enabled: (options?.enabled ?? true) && Boolean(effectiveOrgId),
  });
}

export function useOpenJobs(
  organizationId?: string | null,
  options?: { enabled?: boolean },
) {
  const { user } = useAuth();
  const effectiveOrgId =
    organizationId !== undefined ? organizationId : user?.organizationId;

  return useQuery<Job[]>({
    queryKey: queryKeys.openJobs(effectiveOrgId),
    queryFn: async () => {
      if (!effectiveOrgId) return [];
      return fetchAllJobPages((page, limit) =>
        jobsApi.getAll({
          organizationId: effectiveOrgId,
          status: "PUBLISHED",
          page,
          limit,
        }),
      );
    },
    enabled: (options?.enabled ?? true) && Boolean(effectiveOrgId),
  });
}

export function useJob(id: string | null, options?: { enabled?: boolean }) {
  const { user } = useAuth();
  const orgId = user?.organizationId;
  return useQuery<Job>({
    queryKey: queryKeys.job(id, orgId),
    queryFn: () => {
      if (!id) throw new Error("Job ID is required");
      return jobsApi.getById(id);
    },
    enabled: (options?.enabled ?? true) && Boolean(id && orgId),
  });
}

export function useAllPublicJobs(initialData?: Job[]) {
  return useQuery<Job[]>({
    queryKey: queryKeys.publicJobs(),
    queryFn: () =>
      fetchAllJobPages((page, limit) => jobsApi.getPublic({ page, limit })),
    ...(initialData !== undefined
      ? {
          initialData,
          initialDataUpdatedAt: initialData.length > 0 ? undefined : 0,
        }
      : {}),
    staleTime: 120_000,
  });
}

export function useUpdateJobMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Parameters<typeof jobsApi.update>[1];
    }) => jobsApi.update(id, data),
    onSuccess: (_, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["jobs", variables.id] }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["sourcing"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: (_, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["jobs", variables.id] }),
      ]),
  });
}

export function useCreateJobMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Parameters<typeof jobsApi.create>[0]) =>
      jobsApi.create(data),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["jobs"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "nav-counts"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () => queryClient.invalidateQueries({ queryKey: ["jobs"] }),
  });
}

export function useDeleteJobMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => jobsApi.delete(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["interviews"] }),
        queryClient.invalidateQueries({ queryKey: ["sourcing"] }),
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
        queryClient.invalidateQueries({ queryKey: ["jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
      ]),
  });
}

export function useJobStages(jobId: string | null) {
  const { user } = useAuth();
  return useQuery<PipelineStageItem[]>({
    queryKey: queryKeys.jobStages(jobId, user?.organizationId),
    queryFn: () => {
      if (!jobId) return [];
      return jobsApi.getStages(jobId);
    },
    enabled: Boolean(jobId && user?.organizationId),
  });
}

export function useUpdateJobStagesMutation() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: ({
      jobId,
      stages,
    }: {
      jobId: string;
      stages: UpsertPipelineStagesSchema["stages"];
    }) => jobsApi.updateStages(jobId, { stages }),
    onSuccess: (_, variables) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.jobStages(variables.jobId, user?.organizationId),
        }),
        queryClient.invalidateQueries({ queryKey: ["jobs", variables.jobId] }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: (_, variables) =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.jobStages(variables.jobId, user?.organizationId),
      }),
  });
}
