import { randomUUID } from "node:crypto";
import { test, expect } from "./fixtures/auth-fixtures";

test.describe("Webhook Settings E2E Flow", () => {
  test("Case 1: Admin creates Telegram webhook setting against real API and verifies masked URL persists", async ({
    betaAdminPage: page,
  }) => {
    let createdWebhookId: string | undefined;

    try {
      await page.goto("/settings/integrations/webhooks");

      const addBtn = page.locator("#add-webhook-btn");
      await expect(addBtn).toBeVisible({ timeout: 10000 });
      await addBtn.click();

      const urlInput = page.locator("input[placeholder*='telegram.org']");
      await expect(urlInput).toBeVisible({ timeout: 5000 });
      await urlInput.fill(
        "https://api.telegram.org/bot123456:ABC-DEF/sendMessage",
      );

      const chatIdInput = page.locator("input[placeholder='-100123456789']");
      await expect(chatIdInput).toBeVisible();
      await chatIdInput.fill("-100123456789");

      const saveBtn = page
        .locator("button:has-text('Save'), button:has-text('Lưu')")
        .last();

      const [createRes] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes("/api/webhook-settings") &&
            res.request().method() === "POST",
          { timeout: 10000 },
        ),
        saveBtn.click(),
      ]);
      expect(createRes.status()).toBe(201);
      const createdBody = (await createRes.json()) as {
        id: string;
        webhookUrl: string;
      };
      createdWebhookId = createdBody.id;
      expect(createdBody.webhookUrl).toBe(
        "https://api.telegram.org/bot***/sendMessage",
      );

      await expect(page.locator("text=Telegram").first()).toBeVisible({
        timeout: 8000,
      });
      await expect(
        page
          .locator("text=https://api.telegram.org/bot***/sendMessage")
          .first(),
      ).toBeVisible({ timeout: 8000 });
    } finally {
      if (createdWebhookId) {
        await page.request
          .delete(`/api/webhook-settings/${createdWebhookId}`)
          .catch(() => {});
      }
    }
  });

  test("Case 2: Admin tests real webhook connection and receives server feedback toast", async ({
    betaAdminPage: page,
  }) => {
    const seedRes = await page.request.post("/api/webhook-settings", {
      data: {
        eventType: "DLQ_ALERT",
        provider: "DISCORD",
        webhookUrl: `https://discord.com/api/webhooks/123456/token-${randomUUID().slice(0, 8)}`,
        isEnabled: true,
      },
    });
    expect(seedRes.status()).toBe(201);
    const seeded = (await seedRes.json()) as { id: string };

    try {
      await page.goto("/settings/integrations/webhooks");

      const testRowBtn = page.locator("button:has(svg.lucide-send)").first();
      await expect(testRowBtn).toBeVisible({ timeout: 10000 });

      const [testRes] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes("/api/webhook-settings/test") &&
            res.request().method() === "POST",
          { timeout: 15000 },
        ),
        testRowBtn.click(),
      ]);
      expect([200, 201, 400]).toContain(testRes.status());

      const toast = page.locator(
        "[data-sonner-toast], div[role='alert'], div[role='status']",
      );
      await expect(toast.first()).toBeVisible({ timeout: 8000 });
    } finally {
      await page.request
        .delete(`/api/webhook-settings/${seeded.id}`)
        .catch(() => {});
    }
  });

  test("Case 3: Member cannot see Add Webhook button and sees admin-only warning", async ({
    memberPage: page,
  }) => {
    await page.goto("/settings/integrations/webhooks");

    const adminNotice = page
      .locator("[data-testid='status-state-403'], svg.lucide-shield-alert")
      .first();
    await expect(adminNotice).toBeVisible({ timeout: 10000 });

    const addBtn = page.locator("#add-webhook-btn");
    await expect(addBtn).not.toBeVisible();
  });
});
