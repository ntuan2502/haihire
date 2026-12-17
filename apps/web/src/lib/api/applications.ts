import { api } from "./client";
import type {
  Application,
  ApplicationAiEvaluation,
  ApplicationNote,
  ApplicationStats,
  BatchAiScoreResponse,
  PaginatedResult,
  TimeRangeFilter,
  UpdateApplicationStageInput,
} from "@/types";

export const applicationsApi = {
  listPaginated: async (params?: {
    organizationId?: string;
    page?: number;
    limit?: number;
    search?: string;
    jobId?: string;
    stage?: string;
    score?: string;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
  }): Promise<PaginatedResult<Application>> => {
    const response = await api.get<PaginatedResult<Application>>(
      "/applications",
      { params },
    );
    return response.data;
  },

  getStats: async (
    organizationId?: string,
    timeRange?: TimeRangeFilter,
  ): Promise<ApplicationStats> => {
    const params: { organizationId?: string; timeRange?: TimeRangeFilter } = {};
    if (organizationId) params.organizationId = organizationId;
    if (timeRange) params.timeRange = timeRange;
    const response = await api.get<ApplicationStats>("/applications/stats", {
      params: Object.keys(params).length > 0 ? params : undefined,
    });
    return response.data;
  },

  getByJob: async (
    jobId: string,
    params?: { limit?: number; offset?: number },
  ): Promise<Application[]> => {
    const response = await api.get<Application[]>(
      `/applications/job/${jobId}`,
      { params },
    );
    return response.data;
  },

  getById: async (id: string): Promise<Application> => {
    const response = await api.get<Application>(`/applications/${id}`);
    return response.data;
  },

  apply: async (formData: FormData): Promise<Application> => {
    const response = await api.post<Application>(
      "/applications/apply",
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );
    return response.data;
  },

  updateStage: async (
    id: string,
    stageOrOptions: string | UpdateApplicationStageInput,
    orderIndex = 0,
  ): Promise<Application> => {
    const payload =
      typeof stageOrOptions === "string"
        ? { stage: stageOrOptions, orderIndex }
        : {
            stage: stageOrOptions.stage,
            ...(stageOrOptions.stageId !== undefined
              ? { stageId: stageOrOptions.stageId }
              : {}),
            ...(stageOrOptions.version !== undefined
              ? { version: stageOrOptions.version }
              : {}),
            orderIndex: stageOrOptions.orderIndex ?? orderIndex,
            ...(stageOrOptions.rejectionReason !== undefined
              ? { rejectionReason: stageOrOptions.rejectionReason }
              : {}),
            ...(stageOrOptions.sendRejectionEmail !== undefined
              ? { sendRejectionEmail: stageOrOptions.sendRejectionEmail }
              : {}),
            ...(stageOrOptions.sendOfferEmail !== undefined
              ? { sendOfferEmail: stageOrOptions.sendOfferEmail }
              : {}),
            ...(stageOrOptions.emailTemplateId !== undefined
              ? { emailTemplateId: stageOrOptions.emailTemplateId }
              : {}),
          };
    const response = await api.patch<Application>(
      `/applications/${id}/stage`,
      payload,
    );
    return response.data;
  },

  updateCandidate: async (
    id: string,
    data: {
      firstName?: string;
      lastName?: string;
      displayName?: string | null;
      candidateEmail?: string;
      candidatePhone?: string;
      resumeUrl?: string;
      resumeFileName?: string;
    },
  ): Promise<Application> => {
    const response = await api.patch<Application>(`/applications/${id}`, data);
    return response.data;
  },

  uploadDocument: async (
    id: string,
    file: File,
    type?: string,
  ): Promise<Application> => {
    const formData = new FormData();
    formData.append("file", file);
    const response = await api.post<Application>(
      `/applications/${id}/documents`,
      formData,
      {
        params: type ? { type } : undefined,
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );
    return response.data;
  },

  deleteDocument: async (
    id: string,
    params?: { documentId?: string; url?: string },
  ): Promise<Application> => {
    const response = await api.delete<Application>(
      `/applications/${id}/documents`,
      { params },
    );
    return response.data;
  },

  delete: async (
    id: string,
  ): Promise<{ success: boolean; message: string }> => {
    const response = await api.delete(`/applications/${id}`);
    return response.data;
  },

  getNotes: async (applicationId: string): Promise<ApplicationNote[]> => {
    const response = await api.get<ApplicationNote[]>(
      `/applications/${applicationId}/notes`,
    );
    return response.data;
  },

  addNote: async (
    applicationId: string,
    content: string,
  ): Promise<ApplicationNote> => {
    const response = await api.post<ApplicationNote>(
      `/applications/${applicationId}/notes`,
      { content },
    );
    return response.data;
  },

  updateNote: async (
    applicationId: string,
    noteId: string,
    content: string,
  ): Promise<ApplicationNote> => {
    const response = await api.patch<ApplicationNote>(
      `/applications/${applicationId}/notes/${noteId}`,
      { content },
    );
    return response.data;
  },

  deleteNote: async (
    applicationId: string,
    noteId: string,
  ): Promise<{ success: boolean; id: string }> => {
    const response = await api.delete<{ success: boolean; id: string }>(
      `/applications/${applicationId}/notes/${noteId}`,
    );
    return response.data;
  },

  triggerAiScore: async (
    applicationId: string,
  ): Promise<ApplicationAiEvaluation> => {
    const response = await api.post<ApplicationAiEvaluation>(
      `/applications/${applicationId}/ai-score`,
    );
    return response.data;
  },

  triggerJobBatchAiScore: async (
    jobId: string,
    limit = 20,
  ): Promise<BatchAiScoreResponse> => {
    const response = await api.post<BatchAiScoreResponse>(
      `/applications/job/${jobId}/ai-score-batch`,
      { limit },
    );
    return response.data;
  },
};
