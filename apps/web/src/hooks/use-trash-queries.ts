"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { trashApi } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import type {
  PermanentDeleteTrashResult,
  RestoreTrashResult,
  TrashEntityType,
  TrashListResponse,
} from "@haihire/shared";
import { keepPreviousDataForSameOrg, queryKeys } from "./query-keys";

export interface UseTrashItemsOptions {
  enabled?: boolean;
  page?: number;
  limit?: number;
}

export function useTrashItems(
  type: "all" | TrashEntityType = "all",
  options?: UseTrashItemsOptions,
) {
  const { user } = useAuth();
  const orgId = user?.organizationId;
  const page = options?.page ?? 1;
  const limit = options?.limit ?? 20;

  return useQuery<TrashListResponse>({
    queryKey: queryKeys.trash(orgId, { type, page, limit }),
    queryFn: () => trashApi.list({ type, page, limit }),
    placeholderData: keepPreviousDataForSameOrg(orgId),
    enabled: Boolean(orgId) && (options?.enabled ?? true),
  });
}

const ENTITY_INVALIDATION_KEYS: Record<
  TrashEntityType,
  readonly (readonly string[])[]
> = {
  job: [["jobs"], ["applications"], ["interviews"], ["sourcing"]],
  candidate: [["candidates"], ["applications"], ["interviews"], ["sourcing"]],
  application: [["applications"], ["interviews"], ["jobs"], ["sourcing"]],
  interview: [["interviews"], ["applications"]],
  tracking_link: [["sourcing"], ["jobs"]],
};

export function useRestoreTrashItemMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    RestoreTrashResult,
    unknown,
    { entityType: TrashEntityType; id: string }
  >({
    mutationFn: ({ entityType, id }) => trashApi.restore(entityType, id),
    onSuccess: (_data, variables) => {
      const entityPrefixes = ENTITY_INVALIDATION_KEYS[variables.entityType];
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["trash"] }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "nav-counts"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["organization", "audit-logs"],
        }),
        ...entityPrefixes.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ]);
    },
  });
}

export function usePermanentDeleteTrashItemMutation() {
  const queryClient = useQueryClient();

  const invalidateAffectedQueries = (entityType: TrashEntityType) => {
    const entityPrefixes = ENTITY_INVALIDATION_KEYS[entityType];
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ["trash"] }),
      queryClient.invalidateQueries({
        queryKey: ["organization", "nav-counts"],
      }),
      queryClient.invalidateQueries({
        queryKey: ["organization", "audit-logs"],
      }),
      ...entityPrefixes.map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    ]);
  };

  return useMutation<
    PermanentDeleteTrashResult,
    unknown,
    { entityType: TrashEntityType; id: string }
  >({
    mutationFn: ({ entityType, id }) =>
      trashApi.permanentDelete(entityType, id),
    onSuccess: (_data, variables) =>
      invalidateAffectedQueries(variables.entityType),
    onError: (_err, variables) =>
      invalidateAffectedQueries(variables.entityType),
  });
}
