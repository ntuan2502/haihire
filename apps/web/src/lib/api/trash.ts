import { api } from "./client";
import type {
  RestoreTrashResult,
  TrashEntityType,
  TrashListResponse,
} from "@haihire/shared";

export const trashApi = {
  list: async (type?: "all" | TrashEntityType): Promise<TrashListResponse> => {
    const response = await api.get<TrashListResponse>("/trash", {
      params: type && type !== "all" ? { type } : undefined,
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
};
