export type LocaleCode = "vi" | "en";
export type ThemeMode = "light" | "dark";
export type Severity = "P0" | "P1" | "P2";

export interface RawFinding {
  severity: Severity;
  type:
    | "horizontal-page-overflow"
    | "table-overflow"
    | "clipped-tab"
    | "dialog-overflow"
    | "clipped-control"
    | "heading-truncated"
    | "sticky-chrome-heavy"
    | "header-overlap"
    | "dark-mode-white-surface"
    | "ultrawide-input-stretch"
    | "small-touch-target"
    | "chart-axis-overlap"
    | "runtime-error";
  detail: string;
  measurePx?: number;
  selectorHint?: string;
}

export interface AuditOccurrence {
  routeId: string;
  path: string;
  scenario: string;
  testCase: string;
  deviceId: string;
  deviceLabel: string;
  viewport: string;
  locale: LocaleCode;
  theme: ThemeMode;
  finding: RawFinding;
  screenshotPath?: string;
}

export interface GroupedFinding {
  key: string;
  severity: Severity;
  type: RawFinding["type"];
  routeId: string;
  path: string;
  scenario: string;
  testCase: string;
  worstMeasurePx: number;
  sampleDetail: string;
  sampleSelector?: string;
  affectedDevices: string[];
  affectedCombos: string[];
  occurrenceCount: number;
  screenshotPath?: string;
}

export interface EvalContext {
  device: DeviceProfile;
  theme: ThemeMode;
  isKanbanScrollExpected: boolean;
}

export interface DeviceProfile {
  id: string;
  label: string;
  logicalSize: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
  isMobile: boolean;
  hasTouch: boolean;
}

/**
 * Real-world CSS viewport profiles minus OS taskbar / status bar and browser chrome.
 */
export const DEVICE_PROFILES: readonly DeviceProfile[] = [
  {
    id: "laptop-1080p-100",
    label: "Laptop 1920x1080 (100%)",
    logicalSize: "1920x1080",
    width: 1920,
    height: 950,
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
  },
  {
    id: "laptop-1080p-125",
    label: "Laptop 1920x1080 (125%)",
    logicalSize: "1536x864",
    width: 1536,
    height: 744,
    deviceScaleFactor: 1.25,
    isMobile: false,
    hasTouch: false,
  },
  {
    id: "laptop-1080p-150",
    label: "Laptop 1920x1080 (150%)",
    logicalSize: "1280x720",
    width: 1280,
    height: 608,
    deviceScaleFactor: 1.5,
    isMobile: false,
    hasTouch: false,
  },
  {
    id: "laptop-1200p-100",
    label: "Laptop 1920x1200 (100%)",
    logicalSize: "1920x1200",
    width: 1920,
    height: 1070,
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
  },
  {
    id: "laptop-1200p-125",
    label: "Laptop 1920x1200 (125%)",
    logicalSize: "1536x960",
    width: 1536,
    height: 840,
    deviceScaleFactor: 1.25,
    isMobile: false,
    hasTouch: false,
  },
  {
    id: "laptop-1200p-150",
    label: "Laptop 1920x1200 (150%)",
    logicalSize: "1280x800",
    width: 1280,
    height: 688,
    deviceScaleFactor: 1.5,
    isMobile: false,
    hasTouch: false,
  },
  {
    id: "pad-6-pro-landscape",
    label: "Xiaomi Pad 6 Pro (Landscape)",
    logicalSize: "1440x900",
    width: 1440,
    height: 804,
    deviceScaleFactor: 2,
    isMobile: false,
    hasTouch: true,
  },
  {
    id: "pad-6-pro-portrait",
    label: "Xiaomi Pad 6 Pro (Portrait)",
    logicalSize: "900x1440",
    width: 900,
    height: 1344,
    deviceScaleFactor: 2,
    isMobile: false,
    hasTouch: true,
  },
  {
    id: "s25-ultra-portrait",
    label: "Samsung S25 Ultra (Portrait)",
    logicalSize: "412x891",
    width: 412,
    height: 783,
    deviceScaleFactor: 3.5,
    isMobile: true,
    hasTouch: true,
  },
  {
    id: "s25-ultra-landscape",
    label: "Samsung S25 Ultra (Landscape)",
    logicalSize: "891x412",
    width: 891,
    height: 340,
    deviceScaleFactor: 3.5,
    isMobile: true,
    hasTouch: true,
  },
];

export const LOCALES: readonly LocaleCode[] = ["vi", "en"];
export const THEMES: readonly ThemeMode[] = ["light", "dark"];

export interface DynamicAuditIds {
  jobId: string | null;
  candidateId: string | null;
  applicationId: string | null;
  trackingLinkId: string | null;
  orgSlug: string | null;
  publicJobSlug: string | null;
}

export interface RouteSpec {
  id: string;
  path: string;
  auth: "authenticated" | "unauthenticated";
  group: string;
  testCase: string;
}

export function buildRouteCatalog(ids: DynamicAuditIds): {
  routes: RouteSpec[];
  skippedRoutes: string[];
} {
  const routes: RouteSpec[] = [
    {
      id: "landing",
      path: "/",
      auth: "unauthenticated",
      group: "public",
      testCase: "TC-11",
    },
    {
      id: "careers-dir",
      path: "/careers",
      auth: "unauthenticated",
      group: "public",
      testCase: "TC-11",
    },
    {
      id: "roadmap",
      path: "/roadmap",
      auth: "unauthenticated",
      group: "public",
      testCase: "TC-11",
    },
    {
      id: "privacy",
      path: "/privacy",
      auth: "unauthenticated",
      group: "public",
      testCase: "TC-11",
    },
    {
      id: "terms",
      path: "/terms",
      auth: "unauthenticated",
      group: "public",
      testCase: "TC-11",
    },

    {
      id: "auth-login",
      path: "/auth/login",
      auth: "unauthenticated",
      group: "auth",
      testCase: "TC-12",
    },
    {
      id: "auth-register",
      path: "/auth/register",
      auth: "unauthenticated",
      group: "auth",
      testCase: "TC-12",
    },
    {
      id: "auth-join",
      path: "/auth/join/invalid-token-audit",
      auth: "unauthenticated",
      group: "auth",
      testCase: "TC-12",
    },
    {
      id: "auth-onboarding",
      path: "/auth/onboarding",
      auth: "authenticated",
      group: "auth",
      testCase: "TC-12",
    },

    {
      id: "dashboard",
      path: "/dashboard",
      auth: "authenticated",
      group: "dashboard",
      testCase: "TC-02",
    },
    {
      id: "jobs",
      path: "/jobs",
      auth: "authenticated",
      group: "jobs",
      testCase: "TC-03",
    },
    {
      id: "jobs-new",
      path: "/jobs/new",
      auth: "authenticated",
      group: "jobs",
      testCase: "TC-03",
    },

    {
      id: "candidates",
      path: "/candidates",
      auth: "authenticated",
      group: "candidates",
      testCase: "TC-04",
    },
    {
      id: "candidates-new",
      path: "/candidates/new",
      auth: "authenticated",
      group: "candidates",
      testCase: "TC-04",
    },
    {
      id: "candidates-import",
      path: "/candidates/import",
      auth: "authenticated",
      group: "candidates",
      testCase: "TC-04",
    },

    {
      id: "applications",
      path: "/applications",
      auth: "authenticated",
      group: "applications",
      testCase: "TC-05",
    },
    {
      id: "interviews",
      path: "/interviews",
      auth: "authenticated",
      group: "interviews",
      testCase: "TC-06",
    },
    {
      id: "source-tracking",
      path: "/source-tracking",
      auth: "authenticated",
      group: "sourcing",
      testCase: "TC-07",
    },

    {
      id: "settings",
      path: "/settings",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-08",
    },
    {
      id: "settings-localization",
      path: "/settings/localization",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-08",
    },
    {
      id: "settings-members",
      path: "/settings/members",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-08",
    },
    {
      id: "settings-invitations",
      path: "/settings/members/invitations",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-08",
    },
    {
      id: "settings-links",
      path: "/settings/members/links",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-08",
    },
    {
      id: "settings-roles",
      path: "/settings/roles",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-08",
    },
    {
      id: "settings-audit-log",
      path: "/settings/audit-log",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-08",
    },
    {
      id: "settings-trash",
      path: "/settings/trash",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-08",
    },
    {
      id: "settings-email",
      path: "/settings/email",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-09",
    },
    {
      id: "settings-email-settings",
      path: "/settings/email/settings",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-09",
    },
    {
      id: "settings-email-logs",
      path: "/settings/email/logs",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-09",
    },
    {
      id: "settings-integrations",
      path: "/settings/integrations",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-09",
    },
    {
      id: "settings-integrations-ai",
      path: "/settings/integrations/ai",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-09",
    },
    {
      id: "settings-integrations-webhooks",
      path: "/settings/integrations/webhooks",
      auth: "authenticated",
      group: "settings",
      testCase: "TC-09",
    },

    {
      id: "account",
      path: "/account",
      auth: "authenticated",
      group: "account",
      testCase: "TC-10",
    },
    {
      id: "account-security",
      path: "/account/security",
      auth: "authenticated",
      group: "account",
      testCase: "TC-10",
    },
    {
      id: "account-notifications",
      path: "/account/notifications",
      auth: "authenticated",
      group: "account",
      testCase: "TC-10",
    },
    {
      id: "notifications",
      path: "/notifications",
      auth: "authenticated",
      group: "account",
      testCase: "TC-10",
    },
  ];

  const skippedRoutes: string[] = [];

  if (ids.orgSlug) {
    routes.push({
      id: "careers-org",
      path: `/careers/${ids.orgSlug}`,
      auth: "unauthenticated",
      group: "public",
      testCase: "TC-11",
    });
  } else {
    skippedRoutes.push("careers-org (missing orgSlug)");
  }

  if (ids.orgSlug && ids.publicJobSlug) {
    routes.push({
      id: "careers-job",
      path: `/careers/${ids.orgSlug}/${ids.publicJobSlug}`,
      auth: "unauthenticated",
      group: "public",
      testCase: "TC-11",
    });
  } else {
    skippedRoutes.push("careers-job (missing orgSlug or publicJobSlug)");
  }

  if (ids.jobId) {
    routes.push(
      {
        id: "jobs-detail",
        path: `/jobs/${ids.jobId}`,
        auth: "authenticated",
        group: "jobs",
        testCase: "TC-03",
      },
      {
        id: "jobs-apps",
        path: `/jobs/${ids.jobId}/applications`,
        auth: "authenticated",
        group: "jobs",
        testCase: "TC-03",
      },
      {
        id: "jobs-pipeline",
        path: `/jobs/${ids.jobId}/pipeline`,
        auth: "authenticated",
        group: "jobs",
        testCase: "TC-03",
      },
      {
        id: "jobs-settings",
        path: `/jobs/${ids.jobId}/settings`,
        auth: "authenticated",
        group: "jobs",
        testCase: "TC-03",
      },
      {
        id: "jobs-sourcing",
        path: `/jobs/${ids.jobId}/source-tracking`,
        auth: "authenticated",
        group: "jobs",
        testCase: "TC-03",
      },
    );
  } else {
    skippedRoutes.push(
      "jobs-detail, jobs-apps, jobs-pipeline, jobs-settings, jobs-sourcing (missing jobId)",
    );
  }

  if (ids.candidateId) {
    routes.push(
      {
        id: "candidates-detail",
        path: `/candidates/${ids.candidateId}`,
        auth: "authenticated",
        group: "candidates",
        testCase: "TC-04",
      },
      {
        id: "candidates-edit",
        path: `/candidates/${ids.candidateId}/edit`,
        auth: "authenticated",
        group: "candidates",
        testCase: "TC-04",
      },
    );
  } else {
    skippedRoutes.push(
      "candidates-detail, candidates-edit (missing candidateId)",
    );
  }

  if (ids.applicationId) {
    routes.push({
      id: "applications-detail",
      path: `/applications/${ids.applicationId}`,
      auth: "authenticated",
      group: "applications",
      testCase: "TC-05",
    });
  } else {
    skippedRoutes.push("applications-detail (missing applicationId)");
  }

  if (ids.trackingLinkId) {
    routes.push({
      id: "source-tracking-detail",
      path: `/source-tracking/${ids.trackingLinkId}`,
      auth: "authenticated",
      group: "sourcing",
      testCase: "TC-07",
    });
  } else {
    skippedRoutes.push("source-tracking-detail (missing trackingLinkId)");
  }

  return { routes, skippedRoutes };
}
