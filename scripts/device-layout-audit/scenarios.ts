import type { Page } from "@playwright/test";
import type { DynamicAuditIds } from "./profiles.ts";

export interface InteractiveScenario {
  id: string;
  routeId: string;
  path: string;
  testCase: string;
  isKanbanScrollExpected?: boolean;
  setup: (page: Page) => Promise<boolean>;
}

async function clickFirstVisible(
  page: Page,
  selectors: string[],
): Promise<boolean> {
  for (const sel of selectors) {
    const loc = page.locator(sel).first();
    if ((await loc.count()) > 0 && (await loc.isVisible().catch(() => false))) {
      await loc.click({ timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(300);
      return true;
    }
  }
  return false;
}

export function buildInteractiveScenarios(ids: DynamicAuditIds): {
  scenarios: InteractiveScenario[];
  skippedScenarios: string[];
} {
  const skippedScenarios: string[] = [];
  const scenarios: InteractiveScenario[] = [
    {
      id: "sidebar-collapsed",
      routeId: "dashboard",
      path: "/dashboard",
      testCase: "TC-01",
      setup: async (page) => {
        const trigger = page.locator('[data-sidebar="trigger"]').first();
        if ((await trigger.count()) === 0 || !(await trigger.isVisible()))
          return false;
        await trigger.click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(350);
        return true;
      },
    },
    {
      id: "dashboard-timerange-90d",
      routeId: "dashboard",
      path: "/dashboard?timeRange=90d",
      testCase: "TC-02",
      setup: async () => true,
    },
    {
      id: "jobs-filter-drawer",
      routeId: "jobs",
      path: "/jobs",
      testCase: "TC-03",
      setup: async (page) => {
        const opened = await clickFirstVisible(page, [
          'button:has-text("Bộ lọc")',
          'button:has-text("Lọc")',
          'button:has-text("Filters")',
          'button:has-text("Filter")',
        ]);
        if (!opened) return false;
        return (await page.locator('[role="dialog"]').count()) > 0;
      },
    },
    {
      id: "jobs-wizard-preview-modal",
      routeId: "jobs-new",
      path: "/jobs/new",
      testCase: "TC-03",
      setup: async (page) => {
        const opened = await clickFirstVisible(page, [
          'button:has-text("Xem trước")',
          'button:has-text("Preview")',
          'button[aria-label*="Xem trước"]',
          'button[aria-label*="Preview"]',
        ]);
        if (!opened) return false;
        return (await page.locator('[role="dialog"]').count()) > 0;
      },
    },
    ...(ids.jobId
      ? [
          {
            id: "pipeline-kanban-board",
            routeId: "jobs-pipeline",
            path: `/jobs/${ids.jobId}/pipeline`,
            testCase: "TC-03",
            isKanbanScrollExpected: true,
            setup: async () => true,
          },
        ]
      : []),
    {
      id: "applications-quick-drawer",
      routeId: "applications",
      path: "/applications",
      testCase: "TC-05",
      setup: async (page) => {
        const row = page.locator("tbody tr, main article").first();
        if (
          (await row.count()) === 0 ||
          !(await row.isVisible().catch(() => false))
        ) {
          return false;
        }
        await row.click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(350);
        return (await page.locator('[role="dialog"]').count()) > 0;
      },
    },
    {
      id: "interviews-calendar-month",
      routeId: "interviews",
      path: "/interviews?viewMode=calendar&calendarMode=month",
      testCase: "TC-06",
      setup: async (page) => {
        await page.waitForTimeout(250);
        const calendarBtn = page
          .locator('[role="group"] button[aria-pressed="true"]')
          .filter({ hasText: /Lịch|Calendar/i });
        const monthBtn = page
          .locator(
            '[role="group"] button[aria-pressed="true"], button[aria-selected="true"]',
          )
          .filter({ hasText: /Tháng|Month/i });
        return (await calendarBtn.count()) > 0 && (await monthBtn.count()) > 0;
      },
    },
    {
      id: "interviews-calendar-week",
      routeId: "interviews",
      path: "/interviews?viewMode=calendar&calendarMode=week",
      testCase: "TC-06",
      setup: async (page) => {
        await page.waitForTimeout(250);
        const calendarBtn = page
          .locator('[role="group"] button[aria-pressed="true"]')
          .filter({ hasText: /Lịch|Calendar/i });
        const weekBtn = page
          .locator(
            '[role="group"] button[aria-pressed="true"], button[aria-selected="true"]',
          )
          .filter({ hasText: /Tuần|Week/i });
        return (await calendarBtn.count()) > 0 && (await weekBtn.count()) > 0;
      },
    },
    {
      id: "interviews-schedule-modal",
      routeId: "interviews",
      path: "/interviews",
      testCase: "TC-06",
      setup: async (page) => {
        const opened = await clickFirstVisible(page, [
          'button:has-text("Lên lịch phỏng vấn")',
          'button:has-text("Schedule Interview")',
          'button[aria-label*="Lên lịch"]',
          'button[aria-label*="Schedule"]',
        ]);
        if (!opened) return false;
        return (await page.locator('[role="dialog"]').count()) > 0;
      },
    },
    {
      id: "sourcing-links-tab",
      routeId: "source-tracking",
      path: "/source-tracking?tab=links",
      testCase: "TC-07",
      setup: async () => true,
    },
    {
      id: "sourcing-log-tab",
      routeId: "source-tracking",
      path: "/source-tracking?tab=attribution",
      testCase: "TC-07",
      setup: async (page) => {
        await page.waitForTimeout(200);
        const activeTab = page
          .locator(
            'button[role="tab"][aria-selected="true"], [role="group"] button[aria-pressed="true"]',
          )
          .filter({ hasText: /Nhật ký|Attribution/i });
        return (await activeTab.count()) > 0;
      },
    },
    {
      id: "audit-log-detail-drawer",
      routeId: "settings-audit-log",
      path: "/settings/audit-log",
      testCase: "TC-08",
      setup: async (page) => {
        const opened = await clickFirstVisible(page, [
          'button:has-text("Xem chi tiết")',
          'button:has-text("View details")',
          'button:has-text("Details")',
          "tbody tr",
          "main article",
        ]);
        if (!opened) return false;
        return (await page.locator('[role="dialog"]').count()) > 0;
      },
    },
    {
      id: "email-log-preview-modal",
      routeId: "settings-email-logs",
      path: "/settings/email/logs",
      testCase: "TC-09",
      setup: async (page) => {
        const opened = await clickFirstVisible(page, [
          'button:has-text("Xem chi tiết")',
          'button:has-text("View details")',
          'button:has-text("Details")',
        ]);
        if (!opened) return false;
        return (await page.locator('[role="dialog"]').count()) > 0;
      },
    },
    {
      id: "webhooks-add-modal",
      routeId: "settings-integrations-webhooks",
      path: "/settings/integrations/webhooks",
      testCase: "TC-09",
      setup: async (page) => {
        const opened = await clickFirstVisible(page, ["#add-webhook-btn"]);
        if (!opened) return false;
        return (await page.locator('[role="dialog"]').count()) > 0;
      },
    },
  ];
  if (!ids.jobId) {
    skippedScenarios.push("pipeline-kanban-board (missing jobId)");
  }
  return { scenarios, skippedScenarios };
}
