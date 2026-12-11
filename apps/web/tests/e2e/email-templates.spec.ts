import { randomUUID } from "node:crypto";
import { test, expect } from "./fixtures/auth-fixtures";

test.describe("Email Templates, Flows & Sub-Routes E2E Flow", () => {
  test("Case 1: Admin creates a custom email template via modal and verifies persistence", async ({
    betaAdminPage: page,
  }) => {
    const templateName = `E2E Follow-up ${randomUUID().slice(0, 6)}`;
    await page.goto("/settings/email");

    const newBtn = page.locator("button:has(svg.lucide-plus)").first();
    await expect(newBtn).toBeVisible({ timeout: 10000 });
    await newBtn.click();

    const dialog = page.locator("[role='dialog']");
    await expect(dialog).toBeVisible({ timeout: 5000 });

    await dialog.locator("#new-template-name").fill(templateName);

    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/email/templates") &&
          res.request().method() === "POST",
        { timeout: 10000 },
      ),
      dialog.locator("button[type='submit']").click(),
    ]);
    expect(createRes.status()).toBe(201);

    await expect(page.locator(`text=${templateName}`).first()).toBeVisible({
      timeout: 8000,
    });

    await page.reload();
    await expect(page.locator(`text=${templateName}`).first()).toBeVisible({
      timeout: 10000,
    });
  });

  test("Case 2: Admin assigns/toggles an email flow and visits logs & settings sub-routes cleanly", async ({
    betaAdminPage: page,
  }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 500 && !res.url().includes("favicon")) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto("/settings/email");

    const firstFlowCheckbox = page
      .locator(
        "section [role='switch'], section [role='checkbox'], section input[type='checkbox']:not([aria-hidden='true'])",
      )
      .first();
    await expect(firstFlowCheckbox).toBeVisible({ timeout: 10000 });

    if (await firstFlowCheckbox.isDisabled()) {
      const flowCard = firstFlowCheckbox.locator("xpath=ancestor::div[2]");
      const selectTrigger = flowCard
        .locator("button[role='combobox'], button[aria-haspopup='listbox']")
        .first();
      await selectTrigger.click();
      const firstTemplateOption = page.locator("[role='option']").nth(1);
      await expect(firstTemplateOption).toBeVisible({ timeout: 5000 });

      const [assignRes] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes("/api/email/flows/") &&
            res.request().method() === "PUT",
          { timeout: 10000 },
        ),
        firstTemplateOption.click(),
      ]);
      expect(assignRes.status()).toBe(200);
    }

    await expect(firstFlowCheckbox).toBeEnabled({ timeout: 10000 });
    const wasEnabled = await firstFlowCheckbox.isChecked();

    const [toggleRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/email/flows/") &&
          res.request().method() === "PUT",
        { timeout: 10000 },
      ),
      firstFlowCheckbox.click(),
    ]);
    expect(toggleRes.status()).toBe(200);
    await expect(firstFlowCheckbox).toBeChecked({
      checked: !wasEnabled,
      timeout: 8000,
    });

    await page.reload();
    await expect(firstFlowCheckbox).toBeVisible({ timeout: 10000 });
    await expect(firstFlowCheckbox).toBeChecked({
      checked: !wasEnabled,
      timeout: 8000,
    });

    const logsNav = await page.goto("/settings/email/logs");
    expect(logsNav?.status()).toBe(200);
    await expect(
      page
        .locator(
          "main input[type='text'], main input[type='search'], main input:not([type])",
        )
        .first(),
    ).toBeVisible({
      timeout: 10000,
    });

    const settingsNav = await page.goto("/settings/email/settings");
    expect(settingsNav?.status()).toBe(200);
    await expect(
      page.locator("button:has(svg.lucide-save)").first(),
    ).toBeVisible({ timeout: 10000 });

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test("Case 3: Member sees read-only template library and cannot create templates via API", async ({
    memberPage: page,
  }) => {
    await page.goto("/settings/email");

    await expect(page.locator("button:has(svg.lucide-plus)")).not.toBeVisible();

    const apiRes = await page.request.post("/api/email/templates", {
      data: {
        name: "Unauthorized Template",
        type: "CUSTOM",
        subject: "Forbidden",
        body: "Should fail",
      },
    });
    expect(apiRes.status()).toBe(403);
  });
});
