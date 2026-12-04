import { randomUUID } from "node:crypto";
import { test, expect } from "./fixtures/auth-fixtures";

test.describe("Trash Recovery E2E Flow", () => {
  test("Case 1: Admin soft-deletes a job, sees it in /settings/trash, and restores it cleanly", async ({
    betaAdminPage: page,
  }) => {
    const suffix = randomUUID().slice(0, 8);
    const createJobRes = await page.request.post("/api/jobs", {
      data: {
        title: `E2E Trash Job ${suffix}`,
        department: "Engineering",
        location: "Remote",
        description: "Temporary job for trash restore E2E verification",
        status: "DRAFT",
      },
    });
    expect(createJobRes.status()).toBe(201);
    const createdJob = (await createJobRes.json()) as { id: string };

    const deleteJobRes = await page.request.delete(
      `/api/jobs/${createdJob.id}`,
    );
    expect(deleteJobRes.ok()).toBe(true);

    await page.goto("/settings/trash");
    await expect(page.locator("[data-testid='trash-page']")).toBeVisible({
      timeout: 10000,
    });

    const trashRow = page.locator(
      `[data-testid='trash-item-${createdJob.id}']`,
    );
    await expect(trashRow).toBeVisible({ timeout: 10000 });
    await expect(trashRow).toContainText(`E2E Trash Job ${suffix}`);

    const restoreBtn = trashRow.locator("button:has(svg.lucide-rotate-ccw)");
    await expect(restoreBtn).toBeEnabled();

    const [restoreRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/trash/job/${createdJob.id}/restore`) &&
          res.request().method() === "POST",
        { timeout: 10000 },
      ),
      restoreBtn.click(),
    ]);
    expect([200, 201]).toContain(restoreRes.status());

    await expect(trashRow).not.toBeVisible({ timeout: 10000 });
    await expect(
      page.locator("[data-sonner-toast], div[role='status']").first(),
    ).toBeVisible({ timeout: 8000 });

    const verifyJobRes = await page.request.get(`/api/jobs/${createdJob.id}`);
    expect(verifyJobRes.status()).toBe(200);
  });

  test("Case 2: Child application restore is blocked while parent job is deleted and unblocks once job is restored", async ({
    betaAdminPage: adminPage,
    page,
  }) => {
    const suffix = randomUUID().slice(0, 8);
    const jobRes = await adminPage.request.post("/api/jobs", {
      data: {
        title: `E2E Parent Job ${suffix}`,
        department: "Engineering",
        location: "Hanoi",
        description: "Parent job for dependency-blocked trash restore test",
        status: "PUBLISHED",
      },
    });
    expect(jobRes.status()).toBe(201);
    const job = (await jobRes.json()) as { id: string };

    const applyRes = await page.request.post("/api/applications/apply", {
      data: {
        jobId: job.id,
        firstName: "TrashParent",
        lastName: suffix,
        email: `trash-parent-${suffix}@example.com`,
        privacyConsent: true,
      },
    });
    expect(applyRes.ok()).toBe(true);
    const application = (await applyRes.json()) as { id: string };

    const deleteAppRes = await adminPage.request.delete(
      `/api/applications/${application.id}`,
    );
    expect(deleteAppRes.ok()).toBe(true);

    const deleteJobRes = await adminPage.request.delete(`/api/jobs/${job.id}`);
    expect(deleteJobRes.ok()).toBe(true);

    await adminPage.goto("/settings/trash");
    await expect(adminPage.locator("[data-testid='trash-page']")).toBeVisible({
      timeout: 10000,
    });

    const jobRow = adminPage.locator(`[data-testid='trash-item-${job.id}']`);
    const appRow = adminPage.locator(
      `[data-testid='trash-item-${application.id}']`,
    );
    await expect(jobRow).toBeVisible({ timeout: 10000 });
    await expect(appRow).toBeVisible({ timeout: 10000 });

    const jobRestoreBtn = jobRow.locator("button:has(svg.lucide-rotate-ccw)");
    const appRestoreBtn = appRow.locator("button:has(svg.lucide-rotate-ccw)");
    await expect(jobRestoreBtn).toBeEnabled();
    await expect(appRestoreBtn).toBeDisabled();

    const [restoreJobRes] = await Promise.all([
      adminPage.waitForResponse(
        (res) =>
          res.url().includes(`/api/trash/job/${job.id}/restore`) &&
          res.request().method() === "POST",
        { timeout: 10000 },
      ),
      jobRestoreBtn.click(),
    ]);
    expect([200, 201]).toContain(restoreJobRes.status());

    await expect(jobRow).not.toBeVisible({ timeout: 10000 });
    await expect(appRestoreBtn).toBeEnabled({ timeout: 10000 });

    const [restoreAppRes] = await Promise.all([
      adminPage.waitForResponse(
        (res) =>
          res
            .url()
            .includes(`/api/trash/application/${application.id}/restore`) &&
          res.request().method() === "POST",
        { timeout: 10000 },
      ),
      appRestoreBtn.click(),
    ]);
    expect([200, 201]).toContain(restoreAppRes.status());
    await expect(appRow).not.toBeVisible({ timeout: 10000 });

    const verifyAppRes = await adminPage.request.get(
      `/api/applications/${application.id}`,
    );
    expect(verifyAppRes.status()).toBe(200);
  });

  test("Case 3: Member role without trash permissions sees 403 barrier and cannot restore via API", async ({
    memberPage: page,
  }) => {
    await page.goto("/settings/trash");
    await expect(
      page.locator("[role='alert']:has(svg.lucide-shield-alert)").first(),
    ).toBeVisible({ timeout: 10000 });

    const apiRes = await page.request.post(
      "/api/trash/job/00000000-0000-4000-8000-000000000101/restore",
    );
    expect(apiRes.status()).toBe(403);
  });
});
