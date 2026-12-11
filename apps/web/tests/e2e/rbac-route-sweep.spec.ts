import { randomUUID } from "node:crypto";
import { PERMISSION_LIST, type Permission } from "@haihire/shared";
import { test, expect } from "./fixtures/auth-fixtures";
import {
  extractAuthCookies,
  toPlaywrightCookies,
} from "./fixtures/seed-helpers";

test.describe("RBAC UI Route & Network 403 Sweep", () => {
  test("sweeps permitted and forbidden workspace routes under assigned-only and jobs-only profiles without background 403/500 errors", async ({
    betaTenant,
    browser,
    request,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const ownerHeaders = {
      Cookie: betaTenant.cookieHeader,
      Authorization: `Bearer ${betaTenant.accessToken}`,
    };

    // 1. Register and join an isolated MEMBER user into betaTenant
    const unique = randomUUID().slice(0, 8);
    const memberEmail = `rbac-member-${unique}@example.com`;
    const memberPassword = "E2EIsolatedPassword2026!";

    const regRes = await request.post("/api/auth/register", {
      data: {
        firstName: "Sweep",
        lastName: "Member",
        email: memberEmail,
        password: memberPassword,
        acceptLegalTerms: true,
      },
    });
    expect(regRes.status()).toBe(201);
    const regBody = (await regRes.json()) as {
      accessToken: string;
      user: { id: string };
    };
    const memberId = regBody.user.id;
    let memberParsed = extractAuthCookies(
      regRes.headersArray(),
      regBody.accessToken,
    );

    const inviteRes = await request.post("/api/organizations/my/invite-links", {
      headers: ownerHeaders,
      data: { role: "MEMBER" },
    });
    expect(inviteRes.status()).toBe(201);
    const { token: inviteToken } = (await inviteRes.json()) as {
      token: string;
    };

    const joinRes = await request.post(
      `/api/organizations/invite-links/join/${inviteToken}`,
      {
        headers: {
          Cookie: memberParsed.cookieHeader,
          Authorization: `Bearer ${memberParsed.accessToken}`,
        },
      },
    );
    expect(joinRes.status()).toBe(201);
    const joinParsed = extractAuthCookies(
      joinRes.headersArray(),
      memberParsed.accessToken,
    );
    memberParsed = {
      ...memberParsed,
      ...joinParsed,
      accessToken: joinParsed.accessToken || memberParsed.accessToken,
      refreshToken: joinParsed.refreshToken || memberParsed.refreshToken,
      hasOrg: true,
    };

    // 2. Seed 2 jobs, 2 applications, and 1 interview assigned to memberId
    const job1Res = await request.post("/api/jobs", {
      headers: ownerHeaders,
      data: {
        title: `Assigned Job ${unique}`,
        department: "Engineering",
        location: "Remote",
        description: "E2E RBAC sweep job 1",
        status: "PUBLISHED",
      },
    });
    expect(job1Res.status()).toBe(201);
    const job1 = (await job1Res.json()) as { id: string };

    const job2Res = await request.post("/api/jobs", {
      headers: ownerHeaders,
      data: {
        title: `Unassigned Job ${unique}`,
        department: "Product",
        location: "Remote",
        description: "E2E RBAC sweep job 2",
        status: "PUBLISHED",
      },
    });
    expect(job2Res.status()).toBe(201);
    const job2 = (await job2Res.json()) as { id: string };

    const apply1Res = await request.post("/api/applications/apply", {
      headers: { Cookie: "" },
      data: {
        jobId: job1.id,
        firstName: "Assigned",
        lastName: "Applicant",
        email: `assigned-${unique}@example.com`,
        privacyConsent: true,
      },
    });
    expect(apply1Res.status()).toBe(201);
    const app1 = (await apply1Res.json()) as {
      id: string;
      candidateId: string;
    };

    const apply2Res = await request.post("/api/applications/apply", {
      headers: { Cookie: "" },
      data: {
        jobId: job2.id,
        firstName: "Unassigned",
        lastName: "Applicant",
        email: `unassigned-${unique}@example.com`,
        privacyConsent: true,
      },
    });
    expect(apply2Res.status()).toBe(201);

    const tomorrowIso = new Date(
      Date.now() + 24 * 60 * 60 * 1000,
    ).toISOString();
    const interviewRes = await request.post("/api/interviews", {
      headers: ownerHeaders,
      data: {
        applicationId: app1.id,
        scheduledAt: tomorrowIso,
        type: "TECHNICAL",
        format: "MEET",
        linkOrLocation: "https://meet.example.com/sweep",
        interviewerId: memberId,
        round: 1,
        sendInvitationEmail: false,
      },
    });
    expect(interviewRes.status()).toBe(201);

    const setMemberPermissions = async (granted: ReadonlySet<Permission>) => {
      const res = await request.patch(
        "/api/organizations/my/roles/MEMBER/permissions",
        {
          headers: ownerHeaders,
          data: {
            permissions: PERMISSION_LIST.map((permission) => ({
              permission,
              granted: granted.has(permission),
            })),
          },
        },
      );
      expect(res.status()).toBe(200);
    };

    const memberContext = await browser.newContext({ baseURL });
    await memberContext.addCookies(
      toPlaywrightCookies(memberParsed, baseURL, true),
    );
    const page = await memberContext.newPage();

    const apiFailures: Array<{ url: string; status: number }> = [];
    const pageErrors: string[] = [];

    page.on("response", (res) => {
      const url = res.url();
      if (!url.includes("/api/")) return;
      const status = res.status();
      if (status === 403 || status >= 500) {
        apiFailures.push({ url, status });
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    try {
      // Profile 1: Assigned-only
      await setMemberPermissions(
        new Set<Permission>([
          "org:view",
          "job:view",
          "candidate:view",
          "application:view_assigned",
          "interview:view_own",
        ]),
      );

      const permittedRoutes = [
        "/dashboard",
        "/jobs",
        `/jobs/${job1.id}/pipeline`,
        "/applications",
        `/applications/${app1.id}`,
        "/interviews",
        "/candidates",
        `/candidates/${app1.candidateId}`,
        "/settings",
        "/settings/localization",
      ];

      for (const route of permittedRoutes) {
        await page.goto(route, { waitUntil: "load" });
        await expect(page.locator("main")).toBeVisible({ timeout: 10000 });
        await expect(page.getByRole("alert")).not.toBeVisible();
      }

      // Cross-check assigned-only count visible in /applications
      await page.goto("/applications", { waitUntil: "load" });
      await expect(
        page.getByText(`assigned-${unique}@example.com`),
      ).toBeVisible({
        timeout: 10000,
      });
      await expect(
        page.getByText(`unassigned-${unique}@example.com`),
      ).not.toBeVisible();

      const forbiddenInProfile1 = [
        "/source-tracking",
        "/settings/roles",
        "/settings/members",
        "/settings/email",
        "/settings/audit-log",
        "/settings/integrations/ai",
      ];

      for (const route of forbiddenInProfile1) {
        await page.goto(route, { waitUntil: "load" });
        await expect(page.getByRole("alert").first()).toBeVisible({
          timeout: 10000,
        });
      }

      // Profile 2: Jobs-only (no application/interview/candidate permissions)
      await setMemberPermissions(new Set<Permission>(["org:view", "job:view"]));

      await page.goto("/jobs", { waitUntil: "load" });
      await expect(
        page.getByText(`Assigned Job ${unique}`, { exact: true }),
      ).toBeVisible({
        timeout: 10000,
      });

      const forbiddenInProfile2 = [
        `/jobs/${job1.id}`,
        "/applications",
        "/interviews",
        "/candidates",
      ];
      for (const route of forbiddenInProfile2) {
        await page.goto(route, { waitUntil: "load" });
        await expect(page.getByRole("alert").first()).toBeVisible({
          timeout: 10000,
        });
      }

      expect(apiFailures).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await memberContext.close();
    }
  });
});
