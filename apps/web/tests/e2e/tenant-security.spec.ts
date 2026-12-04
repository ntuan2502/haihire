import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import {
  SEED_ALPHA_ORG_ID,
  createIsolatedTenant,
  loginWithCookies,
  type IsolatedTenantSession,
} from "./fixtures/seed-helpers";

test.describe("Tenant Isolation — HTTP E2E Security Verification", () => {
  test.describe.configure({ mode: "serial" });

  let alphaCookies: string;
  let authToken: string;
  let alphaOrgId: string;
  let betaTenant: IsolatedTenantSession;
  let betaOrgId: string;
  let betaJobId: string;
  let betaCandidateId: string;
  let betaAppId: string;
  let betaWebhookId: string;
  let setupError: string | null = null;

  test.beforeAll(async ({ request }) => {
    if (process.env.E2E_MULTI_TENANT_ENABLED === "false") {
      setupError =
        "Multi-tenant E2E explicitly disabled via E2E_MULTI_TENANT_ENABLED=false";
      return;
    }

    try {
      alphaOrgId = SEED_ALPHA_ORG_ID;
      const alphaSession = await loginWithCookies(
        request,
        "admin@tun.io.vn",
        undefined,
        alphaOrgId,
      );
      alphaCookies = alphaSession.cookieHeader;
      authToken = alphaSession.parsed.accessToken;

      // Provision a completely isolated foreign Beta tenant and sample records
      betaTenant = await createIsolatedTenant(request, "tenant-sec-beta");
      betaOrgId = betaTenant.orgId;
      const betaHeaders = {
        Cookie: betaTenant.cookieHeader,
        Authorization: `Bearer ${betaTenant.accessToken}`,
      };

      const jobRes = await request.post("/api/jobs", {
        headers: betaHeaders,
        data: {
          title: `Beta Security Job ${randomUUID().slice(0, 6)}`,
          department: "Engineering",
          location: "Remote",
          description: "Isolated tenant job",
          status: "PUBLISHED",
        },
      });
      expect(jobRes.status()).toBe(201);
      betaJobId = ((await jobRes.json()) as { id: string }).id;

      const candRes = await request.post("/api/candidates", {
        headers: betaHeaders,
        data: {
          firstName: "Beta",
          lastName: "Candidate",
          email: `beta-cand-${randomUUID().slice(0, 8)}@example.com`,
          phone: "0987654321",
        },
      });
      expect(candRes.status()).toBe(201);
      betaCandidateId = ((await candRes.json()) as { id: string }).id;

      const appRes = await request.post("/api/applications/apply", {
        headers: betaHeaders,
        data: {
          jobId: betaJobId,
          candidateId: betaCandidateId,
        },
      });
      expect(appRes.status()).toBe(201);
      betaAppId = ((await appRes.json()) as { id: string }).id;

      const webhookRes = await request.post("/api/webhook-settings", {
        headers: betaHeaders,
        data: {
          eventType: "DLQ_ALERT",
          provider: "DISCORD",
          webhookUrl: "https://discord.com/api/webhooks/123456/token-e2e",
        },
      });
      expect(webhookRes.status()).toBe(201);
      betaWebhookId = ((await webhookRes.json()) as { id: string }).id;
    } catch (err: unknown) {
      throw new Error("Tenant security setup failed", { cause: err });
    }
  });

  test.beforeEach(() => {
    if (setupError) {
      test.skip(true, `Skipping tenant security test: ${setupError}`);
    }
  });

  // === CONTROL TESTS (Verify normal tenant operations succeed) ===

  test("control: Org Alpha user can GET own candidates", async ({
    request,
  }) => {
    const res = await request.get(
      `/api/candidates?organizationId=${alphaOrgId}`,
      {
        headers: {
          Cookie: alphaCookies,
          Authorization: `Bearer ${authToken}`,
        },
      },
    );

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("data");
    expect(Array.isArray(body.data)).toBe(true);
  });

  // === CROSS-TENANT TESTS (Verify guards and services reject illegal operations) ===

  test("Org Alpha user cannot GET Org Beta candidates (GET rejection)", async ({
    request,
  }) => {
    const res = await request.get(
      `/api/candidates?organizationId=${betaOrgId}`,
      {
        headers: {
          Cookie: alphaCookies,
          Authorization: `Bearer ${authToken}`,
        },
      },
    );

    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.code).toMatch(
      /FORBIDDEN|CROSS_TENANT|CANDIDATE_ORG_MISMATCH|ORG_FORBIDDEN_ACTION/,
    );
  });

  test("Org Alpha user cannot PATCH Org Beta job (PATCH rejection)", async ({
    request,
  }) => {
    const res = await request.patch(`/api/jobs/${betaJobId}`, {
      headers: {
        Cookie: alphaCookies,
        Authorization: `Bearer ${authToken}`,
      },
      data: { title: "Hacked by Org Alpha" },
    });

    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.code).toMatch(
      /FORBIDDEN|JOB_INVALID_ORGANIZATION|CROSS_TENANT|ORG_FORBIDDEN_ACTION/,
    );
  });

  test("Org Alpha user cannot DELETE Org Beta application (DELETE rejection)", async ({
    request,
  }) => {
    const res = await request.delete(`/api/applications/${betaAppId}`, {
      headers: {
        Cookie: alphaCookies,
        Authorization: `Bearer ${authToken}`,
      },
    });

    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.code).toMatch(
      /FORBIDDEN|APPLICATION_INVALID_ORGANIZATION|CROSS_TENANT|ORG_FORBIDDEN_ACTION/,
    );
  });

  test("Org Alpha user cannot PATCH Org Beta webhook setting (PATCH rejection)", async ({
    request,
  }) => {
    const res = await request.patch(`/api/webhook-settings/${betaWebhookId}`, {
      headers: {
        Cookie: alphaCookies,
        Authorization: `Bearer ${authToken}`,
      },
      data: { isEnabled: false },
    });

    expect([403, 404]).toContain(res.status());
    const body = await res.json();
    expect(body.code).toMatch(
      /FORBIDDEN|ORG_FORBIDDEN_ACTION|CROSS_TENANT|WEBHOOK_SETTING_NOT_FOUND/,
    );
  });

  test("the webhook test endpoint rejects private destinations", async ({
    request,
  }) => {
    for (const webhookUrl of [
      "https://127.0.0.1/hook",
      "https://[::ffff:127.0.0.1]/hook",
    ]) {
      const response = await request.post("/api/webhook-settings/test", {
        headers: { Authorization: `Bearer ${authToken}` },
        data: { provider: "GENERIC", webhookUrl },
      });
      expect(response.status()).toBe(400);
      expect(await response.json()).toMatchObject({
        code: "WEBHOOK_PROVIDER_MISMATCH",
      });
    }
  });

  test("only the invite's organization can revoke it", async ({ request }) => {
    const inviteResponse = await request.post(
      "/api/organizations/my/invite-links",
      {
        headers: { Cookie: alphaCookies, Authorization: `Bearer ${authToken}` },
        data: { role: "Member" },
      },
    );
    expect(inviteResponse.status()).toBe(201);
    const { id, token } = await inviteResponse.json();

    const revokePath = `/api/organizations/my/invite-links/${id}`;
    const crossTenant = await request.delete(revokePath, {
      headers: {
        Cookie: betaTenant.cookieHeader,
        Authorization: `Bearer ${betaTenant.accessToken}`,
      },
    });
    expect(crossTenant.status()).toBe(404);

    const preview = await request.get(
      `/api/organizations/invite-links/public/${token}`,
    );
    expect(await preview.json()).toMatchObject({ valid: true });

    const ownTenant = await request.delete(revokePath, {
      headers: { Cookie: alphaCookies, Authorization: `Bearer ${authToken}` },
    });
    expect(ownTenant.status()).toBe(200);
  });

  test("candidate creation rejects a foreign organization in the body", async ({
    request,
  }) => {
    const response = await request.post("/api/candidates", {
      headers: { Authorization: `Bearer ${authToken}`, Cookie: alphaCookies },
      data: {
        organizationId: betaOrgId,
        firstName: "Cross",
        lastName: "Tenant Attempt",
        email: `foreign-candidate-${randomUUID()}@example.com`,
      },
    });
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({
      code: expect.stringMatching(/FORBIDDEN|ORG_FORBIDDEN_ACTION/),
    });
  });

  test("document deletion cannot target another tenant's candidate or application", async ({
    request,
  }) => {
    for (const path of [
      `/api/candidates/${betaCandidateId}/documents`,
      `/api/applications/${betaAppId}/documents`,
    ]) {
      const response = await request.delete(
        `${path}?documentId=${randomUUID()}`,
        {
          headers: {
            Authorization: `Bearer ${authToken}`,
            Cookie: alphaCookies,
          },
        },
      );
      expect(response.status(), path).toBe(403);
    }
  });

  test("a public application response contains only its acknowledgement fields", async ({
    playwright,
    baseURL,
  }) => {
    const anonymous = await playwright.request.newContext({ baseURL });
    try {
      const response = await anonymous.post("/api/applications/apply", {
        data: {
          jobId: betaJobId,
          firstName: "Public",
          lastName: "Applicant",
          candidateEmail: `public-response-${randomUUID()}@example.com`,
          candidatePhone: "+84900000000",
          notes: "Private application note",
          privacyConsent: true,
        },
      });
      expect(response.status()).toBe(201);
      const body = await response.json();
      expect(Object.keys(body).sort()).toEqual([
        "createdAt",
        "id",
        "jobId",
        "stage",
      ]);
      expect(body).toMatchObject({ id: expect.any(String), jobId: betaJobId });
    } finally {
      await anonymous.dispose();
    }
  });

  // === EDGE CASES ===

  test("an organization owner cannot access system email routes", async ({
    request,
  }) => {
    const headers = { Authorization: `Bearer ${authToken}` };
    for (const path of ["config", "logs"]) {
      const response = await request.get(`/api/email/system/${path}`, {
        headers,
      });
      expect(response.status(), path).toBe(404);
    }
    for (const path of ["test", "send"]) {
      const response = await request.post(`/api/email/system/${path}`, {
        headers,
      });
      expect(response.status(), path).toBe(404);
    }
  });

  test("recruitment email is rejected when the organization's provider is missing or incomplete", async ({
    request,
  }) => {
    const slug = `email-isolation-${randomUUID()}`;
    const registration = await request.post("/api/auth/register", {
      data: {
        firstName: "Email",
        lastName: "Isolation Test",
        email: `${slug}@example.com`,
        password: "TenantIsolationTest2026!",
        acceptLegalTerms: true,
      },
    });
    expect(registration.status()).toBe(201);
    const { accessToken } = await registration.json();
    const headers = { Authorization: `Bearer ${accessToken}` };
    const organization = await request.post("/api/organizations", {
      headers,
      data: { name: "Email Isolation Test", slug },
    });
    expect(organization.status()).toBe(201);

    const testEmail = { headers, data: { to: "candidate@example.com" } };
    const missing = await request.post("/api/email/test", testEmail);
    expect(missing.status()).toBe(400);
    expect(await missing.json()).toMatchObject({
      code: "EMAIL_SETTINGS_NOT_FOUND",
    });

    const settings = await request.put("/api/email/settings", {
      headers,
      data: { provider: "RESEND", fromEmail: "recruitment@example.com" },
    });
    expect(settings.status()).toBe(200);

    const incomplete = await request.post("/api/email/test", testEmail);
    expect(incomplete.status()).toBe(400);
    expect(await incomplete.json()).toMatchObject({
      code: "EMAIL_SETTINGS_INVALID",
    });
  });

  test("a newly registered account can read public jobs but cannot read tenant records", async ({
    request,
  }) => {
    const unauthenticated = await request.get(`/api/applications/${betaAppId}`);
    expect(unauthenticated.status()).toBe(401);

    const registration = await request.post("/api/auth/register", {
      data: {
        firstName: "Tenant",
        lastName: "Isolation Test",
        email: `tenant-isolation-${randomUUID()}@example.com`,
        password: "TenantIsolationTest2026!",
        acceptLegalTerms: true,
      },
    });
    expect(registration.status()).toBe(201);
    const { user, accessToken } = await registration.json();
    expect(user.organizationId).toBeNull();
    const headers = { Authorization: `Bearer ${accessToken}` };

    for (const path of [
      `/api/candidates?organizationId=${betaOrgId}`,
      `/api/candidates/${betaCandidateId}`,
      `/api/applications?organizationId=${betaOrgId}`,
      `/api/applications/job/${betaJobId}`,
      `/api/applications/${betaAppId}`,
      `/api/email/logs?organizationId=${betaOrgId}`,
      "/api/interviews",
      `/api/activities/candidate/${betaCandidateId}`,
      `/api/activities/application/${betaAppId}`,
    ]) {
      const response = await request.get(path, { headers });
      expect(response.status(), path).toBe(403);
    }

    const response = await request.get(`/api/jobs/${betaJobId}`, { headers });
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      id: betaJobId,
      applications: [],
      applicationsCount: 0,
    });
  });

  test("Org Alpha user with no organizationId query gets own data only", async ({
    request,
  }) => {
    const res = await request.get("/api/candidates", {
      headers: {
        Cookie: alphaCookies,
        Authorization: `Bearer ${authToken}`,
      },
    });

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("data");
    expect(Array.isArray(body.data)).toBe(true);

    // Verify none of the returned candidates belong to Beta Org
    for (const candidate of body.data) {
      if (candidate.organizationId) {
        expect(candidate.organizationId).not.toBe(betaOrgId);
      }
    }
  });

  test("Trash: cross-tenant list hides Beta items and restore rejects mutation", async ({
    request,
  }) => {
    const alphaHeaders = {
      Cookie: alphaCookies,
      Authorization: `Bearer ${authToken}`,
    };
    const betaHeaders = {
      Cookie: betaTenant.cookieHeader,
      Authorization: `Bearer ${betaTenant.accessToken}`,
    };

    const suffix = randomUUID().slice(0, 8);
    const jobRes = await request.post("/api/jobs", {
      headers: betaHeaders,
      data: {
        title: `Beta Trash Isolation ${suffix}`,
        department: "QA",
        location: "Remote",
        description: "Trash cross-tenant test fixture",
      },
    });
    expect(jobRes.status()).toBe(201);
    const { id: tempBetaJobId } = (await jobRes.json()) as { id: string };

    const deleteRes = await request.delete(`/api/jobs/${tempBetaJobId}`, {
      headers: betaHeaders,
    });
    expect(deleteRes.ok()).toBe(true);

    try {
      const betaTrashRes = await request.get("/api/trash?type=job&limit=100", {
        headers: betaHeaders,
      });
      expect(betaTrashRes.status()).toBe(200);
      const betaTrash = (await betaTrashRes.json()) as {
        items: Array<{ id: string }>;
      };
      expect(betaTrash.items.some((item) => item.id === tempBetaJobId)).toBe(
        true,
      );

      const alphaTrashRes = await request.get("/api/trash?type=job&limit=100", {
        headers: alphaHeaders,
      });
      expect(alphaTrashRes.status()).toBe(200);
      const alphaTrash = (await alphaTrashRes.json()) as {
        items: Array<{ id: string }>;
      };
      expect(alphaTrash.items.some((item) => item.id === tempBetaJobId)).toBe(
        false,
      );

      const crossRestore = await request.post(
        `/api/trash/job/${tempBetaJobId}/restore`,
        { headers: alphaHeaders },
      );
      expect([403, 404]).toContain(crossRestore.status());

      const betaVerifyRes = await request.get("/api/trash?type=job&limit=100", {
        headers: betaHeaders,
      });
      expect(betaVerifyRes.status()).toBe(200);
      const betaVerify = (await betaVerifyRes.json()) as {
        items: Array<{ id: string }>;
      };
      expect(betaVerify.items.some((item) => item.id === tempBetaJobId)).toBe(
        true,
      );
    } finally {
      await request
        .post(`/api/trash/job/${tempBetaJobId}/restore`, {
          headers: betaHeaders,
        })
        .catch(() => undefined);
    }
  });

  test("AI Settings: cross-tenant GET hides connections and PATCH/DELETE reject mutation", async ({
    request,
  }) => {
    const alphaHeaders = {
      Cookie: alphaCookies,
      Authorization: `Bearer ${authToken}`,
    };
    const betaHeaders = {
      Cookie: betaTenant.cookieHeader,
      Authorization: `Bearer ${betaTenant.accessToken}`,
    };

    const suffix = randomUUID().slice(0, 8);
    const connName = `Beta Isolated OpenAI ${suffix}`;
    const createRes = await request.post("/api/ai-settings/connections", {
      headers: betaHeaders,
      data: {
        name: connName,
        provider: "OPENAI",
        defaultModelId: "gpt-5-mini",
        apiKey: `sk-beta-${suffix}`,
        isEnabled: true,
      },
    });
    expect(createRes.status()).toBe(201);
    const { id: betaConnId } = (await createRes.json()) as { id: string };

    try {
      const alphaOverviewRes = await request.get("/api/ai-settings", {
        headers: alphaHeaders,
      });
      expect(alphaOverviewRes.status()).toBe(200);
      const alphaOverview = (await alphaOverviewRes.json()) as {
        connections: Array<{ id: string; name: string }>;
      };
      expect(
        alphaOverview.connections.some(
          (conn) => conn.id === betaConnId || conn.name === connName,
        ),
      ).toBe(false);

      const patchCross = await request.patch(
        `/api/ai-settings/connections/${betaConnId}`,
        {
          headers: alphaHeaders,
          data: { name: "Hijacked Connection" },
        },
      );
      expect([403, 404]).toContain(patchCross.status());

      const deleteCross = await request.delete(
        `/api/ai-settings/connections/${betaConnId}`,
        { headers: alphaHeaders },
      );
      expect([403, 404]).toContain(deleteCross.status());

      const betaOverviewRes = await request.get("/api/ai-settings", {
        headers: betaHeaders,
      });
      expect(betaOverviewRes.status()).toBe(200);
      const betaOverview = (await betaOverviewRes.json()) as {
        connections: Array<{ id: string; name: string }>;
      };
      expect(
        betaOverview.connections.find((conn) => conn.id === betaConnId)?.name,
      ).toBe(connName);
    } finally {
      await request
        .delete(`/api/ai-settings/connections/${betaConnId}`, {
          headers: betaHeaders,
        })
        .catch(() => undefined);
    }
  });

  test("Email: cross-tenant organizationId query and template update/delete are rejected", async ({
    request,
  }) => {
    const alphaHeaders = {
      Cookie: alphaCookies,
      Authorization: `Bearer ${authToken}`,
    };
    const betaHeaders = {
      Cookie: betaTenant.cookieHeader,
      Authorization: `Bearer ${betaTenant.accessToken}`,
    };

    const suffix = randomUUID().slice(0, 8);
    const templateRes = await request.post("/api/email/templates", {
      headers: betaHeaders,
      data: {
        name: `Beta Private Template ${suffix}`,
        subject: `Beta Subject ${suffix}`,
        body: "<p>Beta body</p>",
      },
    });
    expect(templateRes.status()).toBe(201);
    const { id: betaTemplateId } = (await templateRes.json()) as { id: string };

    try {
      const logsCross = await request.get(
        `/api/email/logs?organizationId=${betaOrgId}`,
        { headers: alphaHeaders },
      );
      expect(logsCross.status()).toBe(403);

      const settingsCross = await request.put(
        `/api/email/settings?organizationId=${betaOrgId}`,
        {
          headers: alphaHeaders,
          data: { fromName: "Cross Tenant Hijack" },
        },
      );
      expect(settingsCross.status()).toBe(403);

      const alphaTemplatesRes = await request.get("/api/email/templates", {
        headers: alphaHeaders,
      });
      expect(alphaTemplatesRes.status()).toBe(200);
      const alphaTemplates = (await alphaTemplatesRes.json()) as Array<{
        id: string;
      }>;
      expect(alphaTemplates.some((tpl) => tpl.id === betaTemplateId)).toBe(
        false,
      );

      const updateCross = await request.put(
        `/api/email/templates/${betaTemplateId}`,
        {
          headers: alphaHeaders,
          data: { subject: "Hijacked Email Subject" },
        },
      );
      expect([403, 404]).toContain(updateCross.status());

      const deleteCross = await request.delete(
        `/api/email/templates/${betaTemplateId}`,
        { headers: alphaHeaders },
      );
      expect([403, 404]).toContain(deleteCross.status());

      const betaTemplatesRes = await request.get("/api/email/templates", {
        headers: betaHeaders,
      });
      expect(betaTemplatesRes.status()).toBe(200);
      const betaTemplates = (await betaTemplatesRes.json()) as Array<{
        id: string;
        subject: string;
      }>;
      expect(
        betaTemplates.find((tpl) => tpl.id === betaTemplateId)?.subject,
      ).toBe(`Beta Subject ${suffix}`);
    } finally {
      await request
        .delete(`/api/email/templates/${betaTemplateId}`, {
          headers: betaHeaders,
        })
        .catch(() => undefined);
    }
  });

  test("Sourcing: cross-tenant tracking links exclude Beta links and reject read/mutate/delete", async ({
    request,
  }) => {
    const alphaHeaders = {
      Cookie: alphaCookies,
      Authorization: `Bearer ${authToken}`,
    };
    const betaHeaders = {
      Cookie: betaTenant.cookieHeader,
      Authorization: `Bearer ${betaTenant.accessToken}`,
    };

    const suffix = randomUUID().slice(0, 8);
    const linkName = `Beta Source Link ${suffix}`;
    const createRes = await request.post("/api/sourcing/links", {
      headers: betaHeaders,
      data: {
        name: linkName,
        source: "LINKEDIN",
        jobId: betaJobId,
      },
    });
    expect(createRes.status()).toBe(201);
    const { id: betaLinkId } = (await createRes.json()) as { id: string };

    try {
      const alphaListRes = await request.get("/api/sourcing/links", {
        headers: alphaHeaders,
      });
      expect(alphaListRes.status()).toBe(200);
      const alphaLinksBody = (await alphaListRes.json()) as
        | Array<{ id: string }>
        | { data?: Array<{ id: string }>; items?: Array<{ id: string }> };
      const alphaLinks = Array.isArray(alphaLinksBody)
        ? alphaLinksBody
        : (alphaLinksBody.data ?? alphaLinksBody.items ?? []);
      expect(alphaLinks.some((link) => link.id === betaLinkId)).toBe(false);

      const getCross = await request.get(`/api/sourcing/links/${betaLinkId}`, {
        headers: alphaHeaders,
      });
      expect([403, 404]).toContain(getCross.status());

      const patchCross = await request.patch(
        `/api/sourcing/links/${betaLinkId}`,
        {
          headers: alphaHeaders,
          data: { name: "Hijacked Tracking Link" },
        },
      );
      expect([403, 404]).toContain(patchCross.status());

      const deleteCross = await request.delete(
        `/api/sourcing/links/${betaLinkId}`,
        { headers: alphaHeaders },
      );
      expect([403, 404]).toContain(deleteCross.status());

      const betaVerifyRes = await request.get(
        `/api/sourcing/links/${betaLinkId}`,
        { headers: betaHeaders },
      );
      expect(betaVerifyRes.status()).toBe(200);
      const betaLink = (await betaVerifyRes.json()) as {
        link?: { id: string; name: string };
        name?: string;
      };
      expect(betaLink.link?.name ?? betaLink.name).toBe(linkName);
    } finally {
      await request
        .delete(`/api/sourcing/links/${betaLinkId}`, { headers: betaHeaders })
        .catch(() => undefined);
    }
  });

  test("Roles: unattached user is blocked 403 and Beta role updates remain isolated from Alpha", async ({
    request,
  }) => {
    const alphaHeaders = {
      Cookie: alphaCookies,
      Authorization: `Bearer ${authToken}`,
    };
    const betaHeaders = {
      Cookie: betaTenant.cookieHeader,
      Authorization: `Bearer ${betaTenant.accessToken}`,
    };

    const unattachedRes = await request.post("/api/auth/register", {
      data: {
        firstName: "NoOrg",
        lastName: "Outsider",
        email: `unattached-role-${randomUUID().slice(0, 8)}@example.com`,
        password: "E2EIsolatedPassword2026!",
        acceptLegalTerms: true,
      },
    });
    expect(unattachedRes.status()).toBe(201);
    const unattachedBody = (await unattachedRes.json()) as {
      accessToken: string;
    };
    const outsiderHeaders = {
      Authorization: `Bearer ${unattachedBody.accessToken}`,
    };

    const outsiderGet = await request.get(
      "/api/organizations/my/roles/permissions",
      { headers: outsiderHeaders },
    );
    expect(outsiderGet.status()).toBe(403);

    const outsiderPatch = await request.patch(
      "/api/organizations/my/roles/RECRUITER/permissions",
      {
        headers: outsiderHeaders,
        data: {
          permissions: [{ permission: "candidate:create", granted: false }],
        },
      },
    );
    expect(outsiderPatch.status()).toBe(403);

    const alphaBeforeRes = await request.get(
      "/api/organizations/my/roles/permissions",
      { headers: alphaHeaders },
    );
    expect(alphaBeforeRes.status()).toBe(200);
    const alphaBefore = await alphaBeforeRes.json();

    try {
      const betaPatch = await request.patch(
        "/api/organizations/my/roles/RECRUITER/permissions",
        {
          headers: betaHeaders,
          data: {
            permissions: [{ permission: "candidate:create", granted: false }],
          },
        },
      );
      expect(betaPatch.status()).toBe(200);

      const alphaAfterRes = await request.get(
        "/api/organizations/my/roles/permissions",
        { headers: alphaHeaders },
      );
      expect(alphaAfterRes.status()).toBe(200);
      expect(await alphaAfterRes.json()).toEqual(alphaBefore);
    } finally {
      await request
        .post("/api/organizations/my/roles/reset", { headers: betaHeaders })
        .catch(() => undefined);
    }
  });

  test("Notifications: cross-tenant list hides Alpha items and cross-tenant mark-read cannot mutate them", async ({
    request,
  }) => {
    const alphaHeaders = {
      Cookie: alphaCookies,
      Authorization: `Bearer ${authToken}`,
    };
    const betaHeaders = {
      Cookie: betaTenant.cookieHeader,
      Authorization: `Bearer ${betaTenant.accessToken}`,
    };

    const alphaNotifRes = await request.get("/api/notifications", {
      headers: alphaHeaders,
    });
    expect(alphaNotifRes.status()).toBe(200);
    const alphaNotifBody = (await alphaNotifRes.json()) as {
      items: Array<{ id: string; readAt: string | null }>;
      unreadCount: number;
    };

    const betaNotifRes = await request.get("/api/notifications", {
      headers: betaHeaders,
    });
    expect(betaNotifRes.status()).toBe(200);
    const betaNotifBody = (await betaNotifRes.json()) as {
      items: Array<{ id: string }>;
    };

    const alphaIds = new Set(alphaNotifBody.items.map((item) => item.id));
    for (const betaItem of betaNotifBody.items) {
      expect(alphaIds.has(betaItem.id)).toBe(false);
    }

    const sampleAlphaNotif = alphaNotifBody.items[0];
    expect(sampleAlphaNotif).toBeDefined();
    if (sampleAlphaNotif.readAt === null) {
      await request.patch(`/api/notifications/${sampleAlphaNotif.id}/read`, {
        headers: betaHeaders,
      });
    } else {
      await request.patch(`/api/notifications/${sampleAlphaNotif.id}/unread`, {
        headers: betaHeaders,
      });
    }
    await request.patch("/api/notifications/read", {
      headers: betaHeaders,
    });

    const alphaAfterRes = await request.get("/api/notifications", {
      headers: alphaHeaders,
    });
    expect(alphaAfterRes.status()).toBe(200);
    const alphaAfterBody = (await alphaAfterRes.json()) as {
      items: Array<{ id: string; readAt: string | null }>;
      unreadCount: number;
    };
    const verified = alphaAfterBody.items.find(
      (item) => item.id === sampleAlphaNotif.id,
    );
    expect(verified?.readAt).toBe(sampleAlphaNotif.readAt);
    expect(alphaAfterBody.unreadCount).toBeGreaterThanOrEqual(
      alphaNotifBody.unreadCount,
    );
  });
});
