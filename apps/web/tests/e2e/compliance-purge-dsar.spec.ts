import { randomUUID } from "node:crypto";
import { test, expect } from "./fixtures/auth-fixtures";

test.describe("Wave 2 Legal Compliance: Data Retention, Trash Permanent Delete & Self-Service DSAR", () => {
  test("GET /api/auth/me/export excludes secrets and UI download works in /account", async ({
    betaAdminPage: page,
  }) => {
    const exportRes = await page.request.get("/api/auth/me/export");
    expect(exportRes.status()).toBe(200);
    expect(exportRes.headers()["cache-control"]).toContain("no-store");
    const payload = (await exportRes.json()) as Record<string, unknown>;
    expect(payload.schemaVersion).toBe("1.0");
    const user = payload.user as Record<string, unknown>;
    expect(typeof user.email).toBe("string");
    expect("password" in user).toBe(false);
    expect("avatarObjectKey" in user).toBe(false);
    expect(Array.isArray(payload.organizations)).toBe(true);
    expect(Array.isArray(payload.sessions)).toBe(true);
    expect(Array.isArray(payload.securityLogs)).toBe(true);
    expect(Array.isArray(payload.notificationPreferences)).toBe(true);

    await page.goto("/account", { waitUntil: "networkidle" });
    const privacyCard = page.locator(
      "[data-testid='account-data-privacy-card']",
    );
    await expect(privacyCard).toBeVisible({ timeout: 10000 });

    const [download, uiExportRes] = await Promise.all([
      page.waitForEvent("download", { timeout: 10000 }),
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/auth/me/export") &&
          res.request().method() === "GET",
        { timeout: 10000 },
      ),
      privacyCard.locator("button:has(svg.lucide-download)").click(),
    ]);
    expect(uiExportRes.status()).toBe(200);
    expect(download.suggestedFilename()).toBe("haihire-account-export.json");
  });

  test("Settings retention policy updates rejectedApplicationRetentionDays and persists across reload", async ({
    betaAdminPage: page,
  }) => {
    await page.goto("/settings", { waitUntil: "networkidle" });
    const retentionCard = page.locator(
      "[data-testid='org-data-retention-card']",
    );
    await expect(retentionCard).toBeVisible({ timeout: 10000 });

    const input = retentionCard.locator("#rejected-retention-days-input");
    const originalValue = await input.inputValue();
    const targetValue = originalValue === "60" ? "90" : "60";

    try {
      await input.fill(targetValue);
      const [patchRes] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes("/api/organizations/my") &&
            res.request().method() === "PATCH",
          { timeout: 10000 },
        ),
        retentionCard.locator("button[type='submit']").click(),
      ]);
      expect(patchRes.status()).toBe(200);

      await page.reload({ waitUntil: "networkidle" });
      await expect(page.locator("#rejected-retention-days-input")).toHaveValue(
        targetValue,
        { timeout: 10000 },
      );
    } finally {
      await page.request.patch("/api/organizations/my", {
        data: { rejectedApplicationRetentionDays: Number(originalValue) || 30 },
      });
    }
  });

  test("Manual permanent delete in /settings/trash erases item permanently via confirmation modal", async ({
    betaAdminPage: page,
  }) => {
    const suffix = randomUUID().slice(0, 8);
    const createJobRes = await page.request.post("/api/jobs", {
      data: {
        title: `E2E Purge Job ${suffix}`,
        department: "Engineering",
        location: "Remote",
        description: "Temporary job for manual permanent delete E2E test",
        status: "DRAFT",
      },
    });
    expect(createJobRes.status()).toBe(201);
    const job = (await createJobRes.json()) as { id: string };

    const softDelRes = await page.request.delete(`/api/jobs/${job.id}`);
    expect(softDelRes.ok()).toBe(true);

    await page.goto("/settings/trash", { waitUntil: "networkidle" });
    const trashRow = page.locator(`[data-testid='trash-item-${job.id}']`);
    await expect(trashRow).toBeVisible({ timeout: 10000 });

    const permDeleteBtn = trashRow.locator("button:has(svg.lucide-trash-2)");
    await expect(permDeleteBtn).toBeVisible();
    await permDeleteBtn.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 8000 });

    const [delRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/trash/job/${job.id}`) &&
          res.request().method() === "DELETE",
        { timeout: 10000 },
      ),
      dialog.locator("button[type='submit']").click(),
    ]);
    expect(delRes.status()).toBe(200);
    await expect(trashRow).not.toBeVisible({ timeout: 10000 });

    const listRes = await page.request.get("/api/trash?type=job");
    expect(listRes.status()).toBe(200);
    const trashList = (await listRes.json()) as {
      items: Array<{ id: string }>;
    };
    expect(trashList.items.some((i) => i.id === job.id)).toBe(false);
  });

  test("DELETE /api/auth/me blocks active org owner, requires confirm for soft-deleted org, then deletes and invalidates session", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const request = context.request;
    const suffix = randomUUID().slice(0, 8);
    const email = `e2e-dsar-${suffix}@example.com`;
    const password = "DsarPassword123!";

    const configRes = await request.get("/api/auth/public-config");
    expect(configRes.status()).toBe(200);
    const config = (await configRes.json()) as {
      turnstileEnabled: boolean;
      emailVerificationRequired: boolean;
    };

    test.skip(
      config.emailVerificationRequired,
      "Creating an org requires email verification in this environment",
    );

    try {
      const regRes = await request.post("/api/auth/register", {
        data: {
          firstName: "Dsar",
          lastName: "Tester",
          email,
          password,
          acceptLegalTerms: true,
          ...(config.turnstileEnabled
            ? { captchaToken: "e2e-pass-token" }
            : {}),
        },
      });
      expect(regRes.status()).toBe(201);

      const createOrgRes = await request.post("/api/organizations", {
        data: {
          name: `DSAR Test Org ${suffix}`,
          slug: `dsar-org-${suffix}`,
        },
      });
      expect(createOrgRes.status()).toBe(201);

      // 1. Active org owner is blocked with 409 ACCOUNT_DELETE_ACTIVE_ORG_OWNER
      const blockedActive = await request.delete("/api/auth/me", {
        data: { password, purgeSoftDeletedOrganizations: true },
      });
      expect(blockedActive.status()).toBe(409);
      const activeBody = (await blockedActive.json()) as { code?: string };
      expect(activeBody.code).toBe("ACCOUNT_DELETE_ACTIVE_ORG_OWNER");

      // 2. Soft-delete the owned org
      const softDeleteOrg = await request.delete("/api/organizations/my");
      expect(softDeleteOrg.ok()).toBe(true);

      // 3. Without confirmation, blocked with 409 ACCOUNT_DELETE_TRASH_ORG_CONFIRM_REQUIRED
      const blockedTrash = await request.delete("/api/auth/me", {
        data: { password, purgeSoftDeletedOrganizations: false },
      });
      expect(blockedTrash.status()).toBe(409);
      const trashBody = (await blockedTrash.json()) as { code?: string };
      expect(trashBody.code).toBe("ACCOUNT_DELETE_TRASH_ORG_CONFIRM_REQUIRED");

      // 4. With confirmation, succeeds and clears session
      const deletedRes = await request.delete("/api/auth/me", {
        data: { password, purgeSoftDeletedOrganizations: true },
      });
      expect(deletedRes.status()).toBe(200);
      const deletedBody = (await deletedRes.json()) as {
        success: boolean;
        purgedOrganizationsCount: number;
      };
      expect(deletedBody.success).toBe(true);
      expect(deletedBody.purgedOrganizationsCount).toBe(1);

      const meAfter = await request.get("/api/auth/me");
      expect(meAfter.status()).toBe(401);
    } finally {
      await context.close();
    }
  });
});
