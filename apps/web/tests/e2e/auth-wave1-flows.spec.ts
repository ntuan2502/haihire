import { test, expect } from "@playwright/test";

test.describe("Wave 1 Auth Flows: Public Config, Forgot Password, Reset & Verify Email", () => {
  test("GET /api/auth/public-config returns runtime auth configuration shape", async ({
    request,
  }) => {
    const response = await request.get("/api/auth/public-config");
    expect(response.status()).toBe(200);

    const body = (await response.json()) as {
      turnstileEnabled: unknown;
      turnstileSiteKey: unknown;
      emailVerificationRequired: unknown;
    };
    expect(typeof body.turnstileEnabled).toBe("boolean");
    expect(
      body.turnstileSiteKey === null ||
        typeof body.turnstileSiteKey === "string",
    ).toBe(true);
    expect(typeof body.emailVerificationRequired).toBe("boolean");
  });

  test("navigates from login to forgot-password and renders non-enumerating success state (CWE-204)", async ({
    page,
  }) => {
    await page.goto("/auth/login", { waitUntil: "networkidle" });
    const forgotLink = page.locator('a[href="/auth/forgot-password"]');
    await expect(forgotLink).toBeVisible({ timeout: 10000 });
    await forgotLink.click();

    await expect(page).toHaveURL(/.*\/auth\/forgot-password/);
    await page.waitForLoadState("networkidle");
    const emailInput = page.locator("#forgot-email");
    await expect(emailInput).toBeVisible({ timeout: 10000 });

    await emailInput.fill("nonexistent-e2e@example.com");
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/auth/forgot-password") &&
          res.request().method() === "POST",
        { timeout: 15000 },
      ),
      page.locator('button[type="submit"]').click(),
    ]);

    // Non-enumerating confirmation state replaces the form with a success view and no form alert
    await expect(emailInput).toHaveCount(0, {
      timeout: 10000,
    });
    await expect(page.locator('main [role="alert"]')).toHaveCount(0);
    await expect(page.locator('a[href="/auth/login"]')).toBeVisible();
  });

  test("reset-password with invalid token displays invalid/expired error alert", async ({
    page,
  }) => {
    await page.goto("/auth/reset-password/e2e-invalid-token-000", {
      waitUntil: "networkidle",
    });

    await expect(page.locator("#reset-new-password")).toBeVisible({
      timeout: 10000,
    });
    await page.locator("#reset-new-password").fill("ValidPass123!");
    await page.locator("#reset-confirm-password").fill("ValidPass123!");

    const [resetRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/auth/reset-password") &&
          res.request().method() === "POST",
        { timeout: 15000 },
      ),
      page.locator('button[type="submit"]').click(),
    ]);
    expect(resetRes.status()).toBeGreaterThanOrEqual(400);

    const alert = page.locator('main [role="alert"]');
    await expect(alert).toBeVisible({ timeout: 10000 });
    await expect(
      alert.locator('a[href="/auth/forgot-password"]'),
    ).toBeVisible();
  });

  test("verify-email with invalid token settles into error state (not stuck verifying)", async ({
    page,
  }) => {
    await page.goto("/auth/verify-email/e2e-invalid-token-000", {
      waitUntil: "domcontentloaded",
    });

    // Must settle out of spinner state into the destructive error state with recovery link
    await expect(page.locator(".text-destructive").first()).toBeVisible({
      timeout: 15000,
    });
    await expect(page.locator(".animate-spin")).toHaveCount(0);
    await expect(page.locator('a[href="/auth/login"]')).toBeVisible();
  });
});
