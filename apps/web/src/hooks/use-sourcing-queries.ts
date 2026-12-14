"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sourcingApi } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import { queryKeys } from "./query-keys";
import type {
  CreateTrackingLinkDto,
  UpdateTrackingLinkDto,
  TimeRangeFilter,
  SourcingChannel,
} from "@haihire/shared";

export function useSourcingStatsQuery(
  params?: {
    timeRange?: TimeRangeFilter;
    jobId?: string;
  },
  options?: { enabled?: boolean },
) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.sourcingStats({
      ...params,
      orgId: user?.organizationId,
    }),
    queryFn: () => sourcingApi.getStats(params),
    enabled: Boolean(user?.organizationId) && (options?.enabled ?? true),
    staleTime: 60 * 1000,
  });
}

export function useTrackingLinksQuery(
  params?: {
    page?: number;
    limit?: number;
    search?: string;
    jobId?: string;
    isActive?: boolean;
  },
  options?: { enabled?: boolean },
) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.sourcingLinks({
      ...params,
      orgId: user?.organizationId,
    }),
    queryFn: () => sourcingApi.getLinks(params),
    enabled: Boolean(user?.organizationId) && (options?.enabled ?? true),
    staleTime: 30 * 1000,
  });
}

export function useTrackingLinkDetailQuery(
  id: string,
  params?: { timeRange?: TimeRangeFilter },
  options?: { enabled?: boolean },
) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.sourcingLinkDetail(id, {
      ...params,
      orgId: user?.organizationId,
    }),
    queryFn: () => sourcingApi.getLinkDetails(id, params),
    enabled: Boolean(id && user?.organizationId) && (options?.enabled ?? true),
    staleTime: 30 * 1000,
  });
}

export function useAttributionLogQuery(
  params?: {
    page?: number;
    limit?: number;
    search?: string;
    jobId?: string;
    source?: SourcingChannel;
    timeRange?: TimeRangeFilter;
  },
  options?: { enabled?: boolean },
) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.sourcingAttributionLog({
      ...params,
      orgId: user?.organizationId,
    }),
    queryFn: () => sourcingApi.getAttributionLog(params),
    enabled: Boolean(user?.organizationId) && (options?.enabled ?? true),
    staleTime: 30 * 1000,
  });
}

export function useCreateTrackingLinkMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTrackingLinkDto) => sourcingApi.createLink(data),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["sourcing"] }),
        queryClient.invalidateQueries({ queryKey: ["jobs"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "nav-counts"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () => queryClient.invalidateQueries({ queryKey: ["sourcing"] }),
  });
}

export function useUpdateTrackingLinkMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateTrackingLinkDto }) =>
      sourcingApi.updateLink(id, data),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["sourcing"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () => queryClient.invalidateQueries({ queryKey: ["sourcing"] }),
  });
}

export function useDeleteTrackingLinkMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => sourcingApi.deleteLink(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["sourcing"] }),
        queryClient.invalidateQueries({ queryKey: ["jobs"] }),
        queryClient.invalidateQueries({ queryKey: ["trash"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "nav-counts"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
      ]),
    onError: () => queryClient.invalidateQueries({ queryKey: ["sourcing"] }),
  });
}
