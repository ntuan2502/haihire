import { test, expect } from "./fixtures/auth-fixtures";

test.describe("AI Integrations & Policy Settings E2E Flow", () => {
  test("Case 1: Admin creates an AI connection via modal, sees masked key, and verifies persistence", async ({
    betaAdminPage: page,
  }) => {
    await page.goto("/settings/integrations/ai");

    await expect(page.locator("text=0/20").first()).toBeVisible({
      timeout: 10000,
    });

    const addConnBtn = page.locator("button:has(svg.lucide-plus)").first();
    await expect(addConnBtn).toBeEnabled();
    await addConnBtn.click();

    const dialog = page.locator("[role='dialog']");
    await expect(dialog).toBeVisible({ timeout: 5000 });

    await dialog.locator("input[maxlength='80']").fill("E2E Gemini Primary");
    await dialog
      .locator("input[type='password']")
      .fill("AIzaSyE2ETestKeyValue1234567890abcd");

    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/ai-settings/connections") &&
          !res.url().includes("/test") &&
          res.request().method() === "POST",
        { timeout: 10000 },
      ),
      dialog.locator("button[type='submit']").click(),
    ]);
    expect(createRes.status()).toBe(201);

    await expect(page.locator("text=E2E Gemini Primary").first()).toBeVisible({
      timeout: 8000,
    });
    await expect(page.locator("text=••••abcd").first()).toBeVisible({
      timeout: 8000,
    });

    await page.reload();
    await expect(page.locator("text=E2E Gemini Primary").first()).toBeVisible({
      timeout: 10000,
    });
  });

  test("Case 2: Admin disables and re-enables AI master switch with confirmation and lock banner", async ({
    betaAdminPage: page,
  }) => {
    await page.goto("/settings/integrations/ai");

    const masterSwitch = page.locator("button[role='switch']").first();
    await expect(masterSwitch).toBeVisible({ timeout: 10000 });
    await expect(masterSwitch).toHaveAttribute("aria-checked", "true");

    await masterSwitch.click();

    const confirmDialog = page.locator("[role='dialog']");
    await expect(confirmDialog).toBeVisible({ timeout: 5000 });

    const confirmBtn = confirmDialog.locator("button[type='submit']").first();
    const [disableRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/ai-settings/policy") &&
          res.request().method() === "PUT",
        { timeout: 10000 },
      ),
      confirmBtn.click(),
    ]);
    expect(disableRes.status()).toBe(200);

    await expect(masterSwitch).toHaveAttribute("aria-checked", "false");
    await expect(
      page.locator("[role='status']:has(svg.lucide-lock)").first(),
    ).toBeVisible({ timeout: 8000 });
    await expect(
      page.locator("button:has(svg.lucide-plus)").first(),
    ).toBeDisabled();

    const [enableRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/ai-settings/policy") &&
          res.request().method() === "PUT",
        { timeout: 10000 },
      ),
      masterSwitch.click(),
    ]);
    expect(enableRes.status()).toBe(200);

    await expect(masterSwitch).toHaveAttribute("aria-checked", "true");
    await expect(
      page.locator("button:has(svg.lucide-plus)").first(),
    ).toBeEnabled();
  });

  test("Case 3: Member cannot view AI controls or create AI connections via API", async ({
    memberPage: page,
  }) => {
    await page.goto("/settings/integrations/ai");

    await expect(page.locator("button:has(svg.lucide-plus)")).not.toBeVisible();

    const apiRes = await page.request.post("/api/ai-settings/connections", {
      data: {
        name: "Unauthorized AI Key",
        provider: "GEMINI",
        defaultModelId: "gemini-2.5-flash",
        apiKey: "AIzaSyForbiddenKey1234",
      },
    });
    expect(apiRes.status()).toBe(403);
  });
});
