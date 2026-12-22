import { api } from "./client";
import type {
  PermanentDeleteTrashResult,
  RestoreTrashResult,
  TrashEntityType,
  TrashListResponse,
} from "@haihire/shared";

export interface TrashListParams {
  type?: "all" | TrashEntityType;
  page?: number;
  limit?: number;
}

export const trashApi = {
  list: async (
    params?: "all" | TrashEntityType | TrashListParams,
  ): Promise<TrashListResponse> => {
    const normalized =
      typeof params === "string" || params === undefined
        ? { type: params }
        : params;
    const query: Record<string, string | number> = {};
    if (normalized.type && normalized.type !== "all") {
      query.type = normalized.type;
    }
    if (normalized.page !== undefined) {
      query.page = normalized.page;
    }
    if (normalized.limit !== undefined) {
      query.limit = normalized.limit;
    }
    const response = await api.get<TrashListResponse>("/trash", {
      params: Object.keys(query).length > 0 ? query : undefined,
    });
    return response.data;
  },

  restore: async (
    entityType: TrashEntityType,
    id: string,
  ): Promise<RestoreTrashResult> => {
    const response = await api.post<RestoreTrashResult>(
      `/trash/${entityType}/${id}/restore`,
    );
    return response.data;
  },

  permanentDelete: async (
    entityType: TrashEntityType,
    id: string,
  ): Promise<PermanentDeleteTrashResult> => {
    const response = await api.delete<PermanentDeleteTrashResult>(
      `/trash/${entityType}/${id}`,
    );
    return response.data;
  },
};
