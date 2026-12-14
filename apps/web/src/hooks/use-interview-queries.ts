"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { interviewsApi } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import type {
  Interview,
  CreateInterviewInput,
  UpdateInterviewInput,
  PaginatedResult,
} from "@/types";
import type { InterviewScorecard } from "@/lib/interviews";
import { keepPreviousDataForSameOrg, queryKeys } from "./query-keys";

export function useInterviews(params?: {
  organizationId?: string | null;
  jobId?: string | null;
  applicationId?: string | null;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
  search?: string;
  tab?: string;
  sortBy?: string;
  mine?: boolean;
  enabled?: boolean;
}) {
  const { user } = useAuth();
  const effectiveOrgId =
    params?.organizationId !== undefined
      ? params.organizationId
      : user?.organizationId;

  return useQuery<PaginatedResult<Interview>>({
    queryKey: queryKeys.interviews({
      orgId: effectiveOrgId,
      jobId: params?.jobId,
      applicationId: params?.applicationId,
      startDate: params?.startDate,
      endDate: params?.endDate,
      page: params?.page,
      limit: params?.limit,
      search: params?.search,
      tab: params?.tab,
      sortBy: params?.sortBy,
      ...(params?.mine ? { mine: true } : {}),
    }),
    queryFn: () => {
      if (!effectiveOrgId) {
        return {
          data: [],
          total: 0,
          page: params?.page || 1,
          limit: params?.limit || 15,
          totalPages: 0,
        };
      }
      return interviewsApi.getAll({
        organizationId: effectiveOrgId || undefined,
        jobId: params?.jobId || undefined,
        applicationId: params?.applicationId || undefined,
        startDate: params?.startDate,
        endDate: params?.endDate,
        page: params?.page,
        limit: params?.limit,
        search: params?.search,
        tab: params?.tab,
        sortBy: params?.sortBy,
        ...(params?.mine ? { mine: true } : {}),
      });
    },
    enabled: Boolean(effectiveOrgId) && (params?.enabled ?? true),
    placeholderData:
      keepPreviousDataForSameOrg<PaginatedResult<Interview>>(effectiveOrgId),
  });
}

export function useInterview(
  id: string | null | undefined,
  organizationId?: string | null,
) {
  const { user } = useAuth();
  const effectiveOrgId =
    organizationId !== undefined ? organizationId : user?.organizationId;

  return useQuery<Interview>({
    queryKey: queryKeys.interview(id, effectiveOrgId),
    queryFn: () => {
      if (!id) throw new Error("Interview ID is required");
      return interviewsApi.getById(id);
    },
    enabled: Boolean(id && effectiveOrgId),
  });
}

export function useCreateInterviewMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateInterviewInput) => interviewsApi.create(data),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["interviews"] }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "nav-counts"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["interviews"] }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
      ]),
  });
}

export function useUpdateInterviewMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateInterviewInput }) =>
      interviewsApi.update(id, data),
    onSuccess: (_, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["interviews"] }),
        queryClient.invalidateQueries({
          queryKey: ["interviews", "detail", variables.id],
        }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: (_, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["interviews"] }),
        queryClient.invalidateQueries({
          queryKey: ["interviews", "detail", variables.id],
        }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
      ]),
  });
}

export function useSubmitScorecardMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      scorecard,
    }: {
      id: string;
      scorecard: InterviewScorecard | Record<string, unknown> | string;
    }) => interviewsApi.submitScorecard(id, scorecard),
    onSuccess: (_, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["interviews"] }),
        queryClient.invalidateQueries({
          queryKey: ["interviews", "detail", variables.id],
        }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      ]),
    onError: (_, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["interviews"] }),
        queryClient.invalidateQueries({
          queryKey: ["interviews", "detail", variables.id],
        }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
      ]),
  });
}

export function useResendInterviewInvitationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, templateId }: { id: string; templateId?: string }) =>
      interviewsApi.resendInvitation(id, templateId ? { templateId } : {}),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
        queryClient.invalidateQueries({ queryKey: ["email-logs"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
  });
}

export function useDeleteInterviewMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => interviewsApi.delete(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["interviews"] }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["activities"] }),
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
        queryClient.invalidateQueries({ queryKey: ["interviews"] }),
        queryClient.invalidateQueries({ queryKey: ["applications"] }),
        queryClient.invalidateQueries({ queryKey: ["candidates"] }),
      ]),
  });
}
