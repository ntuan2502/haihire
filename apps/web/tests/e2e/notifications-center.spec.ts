import { randomUUID } from "node:crypto";
import { test, expect } from "./fixtures/auth-fixtures";

test.describe("Notifications Center & Preferences E2E Flow", () => {
  test("Case 1: Admin views notifications inbox, toggles unread filter, and navigates to preferences", async ({
    adminPage: page,
  }) => {
    await page.goto("/notifications");

    await expect(
      page.locator("[data-testid='notifications-shell']"),
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.locator("[data-testid='notifications-content']"),
    ).toBeVisible({ timeout: 10000 });

    const unreadFilterBtn = page
      .locator("[data-testid='notifications-content'] button.rounded-full")
      .nth(1);
    await expect(unreadFilterBtn).toBeVisible({ timeout: 8000 });
    await unreadFilterBtn.click();
    await expect(page).toHaveURL(/status=unread/);

    const settingsBtn = page
      .locator(
        "[data-testid='notifications-content'] button:has(svg.lucide-settings)",
      )
      .first();
    await expect(settingsBtn).toBeVisible();
    await settingsBtn.click();
    await expect(page).toHaveURL(/\/account\/notifications/);
  });

  test("Case 2: Admin updates channel preferences on /account/notifications and verifies persistence", async ({
    betaAdminPage: page,
  }) => {
    await page.goto("/account/notifications");

    const firstCheckbox = page
      .locator(
        "#notifications [role='switch'], #notifications [role='checkbox'], #notifications input[type='checkbox']:not([aria-hidden='true'])",
      )
      .first();
    await expect(firstCheckbox).toBeVisible({ timeout: 10000 });
    const initialChecked = await firstCheckbox.isChecked();

    await firstCheckbox.click();
    expect(await firstCheckbox.isChecked()).toBe(!initialChecked);

    const saveBtn = page
      .locator("#notifications button[type='submit']")
      .first();
    await expect(saveBtn).toBeEnabled();

    const [saveRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/notifications/preferences") &&
          res.request().method() === "PUT",
        { timeout: 10000 },
      ),
      saveBtn.click(),
    ]);
    expect(saveRes.status()).toBe(200);

    await page.reload();
    await expect(firstCheckbox).toBeVisible({ timeout: 10000 });
    await expect(firstCheckbox).toBeChecked({
      checked: !initialChecked,
      timeout: 8000,
    });
  });

  test("Case 3: Public application generates a real website notification that can be marked read", async ({
    betaAdminPage: adminPage,
    page,
  }) => {
    const suffix = randomUUID().slice(0, 8);
    const jobRes = await adminPage.request.post("/api/jobs", {
      data: {
        title: `E2E Notif Job ${suffix}`,
        department: "Engineering",
        location: "Remote",
        description: "Job for notification delivery E2E test",
        status: "PUBLISHED",
      },
    });
    expect(jobRes.status()).toBe(201);
    const job = (await jobRes.json()) as { id: string };

    const applyRes = await page.request.post("/api/applications/apply", {
      data: {
        jobId: job.id,
        firstName: "Notif",
        lastName: suffix,
        email: `notif-${suffix}@example.com`,
        privacyConsent: true,
      },
    });
    expect(applyRes.ok()).toBe(true);

    await adminPage.goto("/notifications");
    await expect(
      adminPage.locator("[data-testid='notifications-content']"),
    ).toBeVisible({ timeout: 10000 });

    const readAllBtn = adminPage
      .locator(
        "[data-testid='notifications-content'] button:has(svg.lucide-check-check)",
      )
      .first();
    await expect(readAllBtn).toBeEnabled({ timeout: 12000 });

    const [markAllRes] = await Promise.all([
      adminPage.waitForResponse(
        (res) =>
          res.url().includes("/api/notifications/read") &&
          res.request().method() === "PATCH",
        { timeout: 10000 },
      ),
      readAllBtn.click(),
    ]);
    expect(markAllRes.status()).toBe(200);
    await expect(readAllBtn).toBeDisabled({ timeout: 8000 });
  });
});
