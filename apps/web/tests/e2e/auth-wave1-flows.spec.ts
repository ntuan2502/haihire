import { randomUUID } from "node:crypto";
import { test, expect, type APIRequestContext } from "@playwright/test";

const MAILPIT_API_BASE = "http://127.0.0.1:8025";

interface PublicAuthConfigResponse {
  turnstileEnabled: boolean;
  turnstileSiteKey: string | null;
  emailVerificationRequired: boolean;
}

interface MailpitListResponse {
  messages?: Array<{
    ID: string;
    To?: Array<{ Address?: string }>;
  }>;
}

interface MailpitMessageResponse {
  HTML?: string;
  Text?: string;
}

async function fetchPublicAuthConfig(
  request: APIRequestContext,
): Promise<PublicAuthConfigResponse> {
  const response = await request.get("/api/auth/public-config");
  expect(response.status()).toBe(200);
  return (await response.json()) as PublicAuthConfigResponse;
}

async function isMailpitReachable(
  request: APIRequestContext,
): Promise<boolean> {
  try {
    const response = await request.get(
      `${MAILPIT_API_BASE}/api/v1/messages?limit=1`,
      { timeout: 2000 },
    );
    return response.status() === 200;
  } catch {
    return false;
  }
}

async function waitForMailpitLink(
  request: APIRequestContext,
  recipientEmail: string,
  pathRegex: RegExp,
  timeoutMs = 15000,
): Promise<string> {
  const target = recipientEmail.toLowerCase();
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const listRes = await request.get(
      `${MAILPIT_API_BASE}/api/v1/messages?limit=25`,
    );
    if (listRes.status() === 200) {
      const list = (await listRes.json()) as MailpitListResponse;
      for (const summary of list.messages ?? []) {
        const recipients = summary.To ?? [];
        const matchesRecipient = recipients.some(
          (entry) => entry.Address?.toLowerCase() === target,
        );
        if (!matchesRecipient) continue;

        const msgRes = await request.get(
          `${MAILPIT_API_BASE}/api/v1/message/${encodeURIComponent(summary.ID)}`,
        );
        if (msgRes.status() !== 200) continue;
        const message = (await msgRes.json()) as MailpitMessageResponse;
        const content = `${message.HTML ?? ""}\n${message.Text ?? ""}`;
        const match = content.match(pathRegex);
        if (match?.[0]) {
          return match[0];
        }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  throw new Error(
    `Timed out waiting for Mailpit email to '${recipientEmail}' matching ${String(pathRegex)}`,
  );
}

test.describe("Wave 1 Auth Flows: Public Config, Forgot Password, Reset & Verify Email", () => {
  test("GET /api/auth/public-config returns runtime auth configuration shape", async ({
    request,
  }) => {
    const body = await fetchPublicAuthConfig(request);
    expect(typeof body.turnstileEnabled).toBe("boolean");
    expect(
      body.turnstileSiteKey === null ||
        typeof body.turnstileSiteKey === "string",
    ).toBe(true);
    expect(typeof body.emailVerificationRequired).toBe("boolean");
  });

  test("navigates from login to forgot-password and renders non-enumerating success state (CWE-204)", async ({
    page,
    request,
  }) => {
    const config = await fetchPublicAuthConfig(request);
    test.skip(
      config.turnstileEnabled,
      "Skipped when Turnstile is enabled in active environment",
    );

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

  test("completes full email verification happy path via Mailpit", async ({
    page,
    request,
  }) => {
    const config = await fetchPublicAuthConfig(request);
    test.skip(
      config.turnstileEnabled || !(await isMailpitReachable(request)),
      "Requires Mailpit without Turnstile",
    );

    const email = `wave1-verify-${randomUUID()}@example.com`;
    const regRes = await request.post("/api/auth/register", {
      data: {
        firstName: "Wave1",
        lastName: "Verify",
        email,
        password: "Wave1VerifyPassword2026!",
        acceptLegalTerms: true,
      },
    });
    expect(regRes.status()).toBe(201);
    const { accessToken } = (await regRes.json()) as { accessToken: string };
    expect(accessToken).toBeTruthy();

    const verifyPath = await waitForMailpitLink(
      request,
      email,
      /\/auth\/verify-email\/[A-Za-z0-9._~-]+/,
    );

    await page.goto(verifyPath, { waitUntil: "domcontentloaded" });
    await expect(page.locator(".animate-spin")).toHaveCount(0, {
      timeout: 15000,
    });
    await expect(page.locator("main .text-destructive")).toHaveCount(0);
    await expect(page.locator('a[href="/auth/login"]')).toBeVisible();

    const meRes = await request.get("/api/auth/me", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(meRes.status()).toBe(200);
    const me = (await meRes.json()) as {
      emailVerified?: boolean;
      emailVerifiedAt?: string | null;
    };
    expect(me.emailVerified).toBe(true);
    expect(me.emailVerifiedAt).toBeTruthy();
  });

  test("completes full password reset happy path via Mailpit and invalidates old sessions", async ({
    page,
    request,
  }) => {
    const config = await fetchPublicAuthConfig(request);
    test.skip(
      config.turnstileEnabled || !(await isMailpitReachable(request)),
      "Requires Mailpit without Turnstile",
    );

    const email = `wave1-reset-${randomUUID()}@example.com`;
    const oldPassword = "Wave1OldPassword2026!";
    const newPassword = "Wave1NewPassword2026!";

    const regRes = await request.post("/api/auth/register", {
      data: {
        firstName: "Wave1",
        lastName: "Reset",
        email,
        password: oldPassword,
        acceptLegalTerms: true,
      },
    });
    expect(regRes.status()).toBe(201);
    const { accessToken: oldToken } = (await regRes.json()) as {
      accessToken: string;
    };
    expect(oldToken).toBeTruthy();

    const forgotRes = await request.post("/api/auth/forgot-password", {
      data: { email },
    });
    expect(forgotRes.status()).toBe(200);

    const resetPath = await waitForMailpitLink(
      request,
      email,
      /\/auth\/reset-password\/[A-Za-z0-9._~-]+/,
    );

    await page.goto(resetPath, { waitUntil: "networkidle" });
    await expect(page.locator("#reset-new-password")).toBeVisible({
      timeout: 10000,
    });
    await page.locator("#reset-new-password").fill(newPassword);
    await page.locator("#reset-confirm-password").fill(newPassword);

    const [resetRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/auth/reset-password") &&
          res.request().method() === "POST",
        { timeout: 15000 },
      ),
      page.locator('button[type="submit"]').click(),
    ]);
    expect(resetRes.status()).toBe(200);

    await expect(page.locator("#reset-new-password")).toHaveCount(0, {
      timeout: 10000,
    });
    await expect(page.locator('main [role="alert"]')).toHaveCount(0);
    await expect(page.locator('a[href="/auth/login"]')).toBeVisible();

    const revokedMeRes = await request.get("/api/auth/me", {
      headers: { Authorization: `Bearer ${oldToken}` },
    });
    expect(revokedMeRes.status()).toBe(401);

    const oldLoginRes = await request.post("/api/auth/login", {
      data: { email, password: oldPassword },
    });
    expect(oldLoginRes.status()).toBe(401);

    const newLoginRes = await request.post("/api/auth/login", {
      data: { email, password: newPassword },
    });
    expect(newLoginRes.status()).toBe(200);
  });
});
