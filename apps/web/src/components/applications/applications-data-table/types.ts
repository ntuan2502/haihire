import type { ReactNode } from "react";
import type { Job, Application, ApplicationStage } from "@/types";
import type { ApplicationDetailTab } from "@/components/applications/detail/application-detail-tabs";

export type SortField =
  "candidate" | "email" | "job" | "status" | "score" | "applied";
export type SortDirection = "asc" | "desc";

export interface ApplicationsDataTableProps {
  applications: Application[];
  jobs: Job[];
  loading?: boolean;
  fixedJobId?: string;
  extraActions?: ReactNode;
  emptyStateAction?: ReactNode;
  onViewInPipeline?: (appId: string, stage: ApplicationStage) => void;
  totalCount?: number;
  totalPages?: number;
  currentPage?: number;
  rowsPerPage?: number;
  search?: string;
  stageFilter?: string;
  scoreFilter?: string;
  sortField?: SortField;
  sortDirection?: SortDirection;
  selectedAppId?: string | null;
  drawerTab?: DrawerTabId;
  stageCounts?: Record<string, number>;
  jobFilter?: string;
  onPageChange?: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  onSearchChange?: (search: string) => void;
  onStageFilterChange?: (stage?: string) => void;
  onScoreFilterChange?: (score?: string) => void;
  onSortChange?: (field: SortField, direction: SortDirection) => void;
  onSelectedAppIdChange?: (appId: string | null) => void;
  onDrawerTabChange?: (tab: DrawerTabId) => void;
  onJobFilterChange?: (jobId?: string) => void;
}

export type DrawerTabId = ApplicationDetailTab;
