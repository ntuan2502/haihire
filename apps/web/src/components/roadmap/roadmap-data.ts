export type RoadmapStatus = "shipped" | "in_progress" | "planned";

export type RoadmapPillar =
  "core_ats" | "ai_automation" | "compliance_security" | "growth_ops";

export type RoadmapIconName =
  | "shield_check"
  | "briefcase"
  | "kanban"
  | "cpu"
  | "calendar_check"
  | "upload_cloud"
  | "mail"
  | "history"
  | "scale"
  | "user_check"
  | "globe"
  | "calendar_sync"
  | "file_signature"
  | "bar_chart"
  | "inbox"
  | "sparkles"
  | "activity";

export interface RoadmapItem {
  id: string;
  status: RoadmapStatus;
  pillar: RoadmapPillar;
  icon: RoadmapIconName;
  titleKey: string;
  descriptionKey: string;
  tagKey: string;
}

export interface RoadmapCounts {
  total: number;
  shipped: number;
  inProgress: number;
  planned: number;
}

export const ROADMAP_STATUS_ORDER: readonly RoadmapStatus[] = [
  "shipped",
  "in_progress",
  "planned",
];

export const ROADMAP_PILLARS: readonly {
  id: RoadmapPillar;
  labelKey: string;
}[] = [
  { id: "core_ats", labelKey: "roadmap.pillars.coreAts" },
  { id: "ai_automation", labelKey: "roadmap.pillars.aiAutomation" },
  { id: "compliance_security", labelKey: "roadmap.pillars.complianceSecurity" },
  { id: "growth_ops", labelKey: "roadmap.pillars.growthOps" },
];

export const ROADMAP_ITEMS: readonly RoadmapItem[] = [
  // Shipped
  {
    id: "multi-tenant-rbac",
    status: "shipped",
    pillar: "compliance_security",
    icon: "shield_check",
    titleKey: "roadmap.items.multiTenantRbac.title",
    descriptionKey: "roadmap.items.multiTenantRbac.description",
    tagKey: "roadmap.tags.released",
  },
  {
    id: "jobs-careers",
    status: "shipped",
    pillar: "core_ats",
    icon: "briefcase",
    titleKey: "roadmap.items.jobsCareers.title",
    descriptionKey: "roadmap.items.jobsCareers.description",
    tagKey: "roadmap.tags.released",
  },
  {
    id: "kanban-pipeline",
    status: "shipped",
    pillar: "core_ats",
    icon: "kanban",
    titleKey: "roadmap.items.kanbanPipeline.title",
    descriptionKey: "roadmap.items.kanbanPipeline.description",
    tagKey: "roadmap.tags.released",
  },
  {
    id: "ai-gateway",
    status: "shipped",
    pillar: "ai_automation",
    icon: "cpu",
    titleKey: "roadmap.items.aiGateway.title",
    descriptionKey: "roadmap.items.aiGateway.description",
    tagKey: "roadmap.tags.released",
  },
  {
    id: "interviews-scorecards",
    status: "shipped",
    pillar: "core_ats",
    icon: "calendar_check",
    titleKey: "roadmap.items.interviewsScorecards.title",
    descriptionKey: "roadmap.items.interviewsScorecards.description",
    tagKey: "roadmap.tags.released",
  },
  {
    id: "import-sourcing",
    status: "shipped",
    pillar: "growth_ops",
    icon: "upload_cloud",
    titleKey: "roadmap.items.importSourcing.title",
    descriptionKey: "roadmap.items.importSourcing.description",
    tagKey: "roadmap.tags.released",
  },
  {
    id: "email-realtime",
    status: "shipped",
    pillar: "ai_automation",
    icon: "mail",
    titleKey: "roadmap.items.emailRealtime.title",
    descriptionKey: "roadmap.items.emailRealtime.description",
    tagKey: "roadmap.tags.released",
  },
  {
    id: "trash-audit-i18n",
    status: "shipped",
    pillar: "compliance_security",
    icon: "history",
    titleKey: "roadmap.items.trashAuditI18n.title",
    descriptionKey: "roadmap.items.trashAuditI18n.description",
    tagKey: "roadmap.tags.released",
  },

  // In Progress
  {
    id: "vn-data-law",
    status: "in_progress",
    pillar: "compliance_security",
    icon: "scale",
    titleKey: "roadmap.items.vnDataLaw.title",
    descriptionKey: "roadmap.items.vnDataLaw.description",
    tagKey: "roadmap.tags.nearTerm",
  },
  {
    id: "ai-governance",
    status: "in_progress",
    pillar: "ai_automation",
    icon: "shield_check",
    titleKey: "roadmap.items.aiGovernance.title",
    descriptionKey: "roadmap.items.aiGovernance.description",
    tagKey: "roadmap.tags.nearTerm",
  },
  {
    id: "candidate-portal",
    status: "in_progress",
    pillar: "core_ats",
    icon: "user_check",
    titleKey: "roadmap.items.candidatePortal.title",
    descriptionKey: "roadmap.items.candidatePortal.description",
    tagKey: "roadmap.tags.nearTerm",
  },
  {
    id: "google-jobs-seo",
    status: "in_progress",
    pillar: "growth_ops",
    icon: "globe",
    titleKey: "roadmap.items.googleJobsSeo.title",
    descriptionKey: "roadmap.items.googleJobsSeo.description",
    tagKey: "roadmap.tags.nearTerm",
  },

  // Planned
  {
    id: "calendar-video-sync",
    status: "planned",
    pillar: "ai_automation",
    icon: "calendar_sync",
    titleKey: "roadmap.items.calendarVideoSync.title",
    descriptionKey: "roadmap.items.calendarVideoSync.description",
    tagKey: "roadmap.tags.upcoming",
  },
  {
    id: "offer-approvals",
    status: "planned",
    pillar: "core_ats",
    icon: "file_signature",
    titleKey: "roadmap.items.offerApprovals.title",
    descriptionKey: "roadmap.items.offerApprovals.description",
    tagKey: "roadmap.tags.upcoming",
  },
  {
    id: "funnel-analytics",
    status: "planned",
    pillar: "growth_ops",
    icon: "bar_chart",
    titleKey: "roadmap.items.funnelAnalytics.title",
    descriptionKey: "roadmap.items.funnelAnalytics.description",
    tagKey: "roadmap.tags.upcoming",
  },
  {
    id: "email-threading",
    status: "planned",
    pillar: "core_ats",
    icon: "inbox",
    titleKey: "roadmap.items.emailThreading.title",
    descriptionKey: "roadmap.items.emailThreading.description",
    tagKey: "roadmap.tags.upcoming",
  },
  {
    id: "onboarding-quotas",
    status: "planned",
    pillar: "growth_ops",
    icon: "sparkles",
    titleKey: "roadmap.items.onboardingQuotas.title",
    descriptionKey: "roadmap.items.onboardingQuotas.description",
    tagKey: "roadmap.tags.upcoming",
  },
  {
    id: "async-exports-ops",
    status: "planned",
    pillar: "growth_ops",
    icon: "activity",
    titleKey: "roadmap.items.asyncExportsOps.title",
    descriptionKey: "roadmap.items.asyncExportsOps.description",
    tagKey: "roadmap.tags.upcoming",
  },
];

export function getRoadmapCounts(items: readonly RoadmapItem[]): RoadmapCounts {
  let shipped = 0;
  let inProgress = 0;
  let planned = 0;

  for (const item of items) {
    if (item.status === "shipped") shipped += 1;
    else if (item.status === "in_progress") inProgress += 1;
    else planned += 1;
  }

  return {
    total: items.length,
    shipped,
    inProgress,
    planned,
  };
}
