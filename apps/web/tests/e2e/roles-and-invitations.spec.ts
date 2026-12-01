import { randomUUID } from "node:crypto";
import { test, expect } from "./fixtures/auth-fixtures";

test.describe("RBAC Roles Matrix & Member Invitations E2E Flow", () => {
  test("Case 1: Admin toggles non-admin permission, saves, reloads, and resets matrix to defaults", async ({
    betaAdminPage: page,
  }) => {
    await page.goto("/settings/roles");

    const adminCheckbox = page.locator("input[id^='perm-ADMIN-']").first();
    await expect(adminCheckbox).toBeVisible({ timeout: 10000 });
    await expect(adminCheckbox).toBeChecked();
    await expect(adminCheckbox).toBeDisabled();

    const interviewerCheckbox = page
      .locator("input[id^='perm-INTERVIEWER-']:not([disabled])")
      .first();
    await expect(interviewerCheckbox).toBeVisible({ timeout: 10000 });
    const initialChecked = await interviewerCheckbox.isChecked();

    await interviewerCheckbox.click();
    expect(await interviewerCheckbox.isChecked()).toBe(!initialChecked);

    const saveBtn = page.locator("button:has(svg.lucide-save)").first();
    await expect(saveBtn).toBeEnabled();

    const [saveRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/organizations/my/roles/") &&
          res.request().method() === "PATCH",
        { timeout: 10000 },
      ),
      saveBtn.click(),
    ]);
    expect(saveRes.status()).toBe(200);

    await page.reload();
    await expect(interviewerCheckbox).toBeVisible({ timeout: 10000 });
    await expect(interviewerCheckbox).toBeChecked({
      checked: !initialChecked,
      timeout: 8000,
    });

    const resetBtn = page.locator("button:has(svg.lucide-refresh-cw)").first();
    await expect(resetBtn).toBeEnabled();
    await resetBtn.click();

    const dialog = page.locator("[role='dialog']");
    await expect(dialog).toBeVisible({ timeout: 5000 });

    const confirmBtn = dialog.locator("button[type='submit']").first();
    const [resetRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/organizations/my/roles/reset") &&
          res.request().method() === "POST",
        { timeout: 10000 },
      ),
      confirmBtn.click(),
    ]);
    expect([200, 201]).toContain(resetRes.status());
    await expect(dialog).not.toBeVisible({ timeout: 8000 });
    await expect(interviewerCheckbox).toBeChecked({
      checked: initialChecked,
      timeout: 8000,
    });
  });

  test("Case 2: Admin sends an email invitation on /settings/members/invitations and revokes it", async ({
    betaAdminPage: page,
  }) => {
    const invitedEmail = `e2e-invite-${randomUUID().slice(0, 8)}@example.com`;
    await page.goto("/settings/members/invitations");

    const openInviteBtn = page
      .locator("button:has(svg.lucide-user-plus)")
      .first();
    await expect(openInviteBtn).toBeVisible({ timeout: 10000 });
    await openInviteBtn.click();

    const emailInput = page.locator("form input[type='email']").first();
    await expect(emailInput).toBeVisible({ timeout: 5000 });
    await emailInput.fill(invitedEmail);

    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/organizations/my/invite-links") &&
          res.request().method() === "POST",
        { timeout: 10000 },
      ),
      page.locator("form button[type='submit']").first().click(),
    ]);
    expect(createRes.status()).toBe(201);

    await expect(page.locator(`text=${invitedEmail}`).first()).toBeVisible({
      timeout: 8000,
    });

    const revokeBtn = page.locator("button:has(svg.lucide-trash-2)").first();
    await expect(revokeBtn).toBeVisible();
    await revokeBtn.click();

    const dialog = page.locator("[role='dialog']");
    await expect(dialog).toBeVisible({ timeout: 5000 });

    const confirmInput = dialog.locator("input").first();
    const labelText =
      (await dialog.locator("label").first().textContent()) || "";
    const quotedMatch = labelText.match(/"([^"]+)"/);
    await confirmInput.fill(quotedMatch?.[1] || "THU HỒI");

    const confirmRevokeBtn = dialog.locator("button[type='submit']").first();
    await expect(confirmRevokeBtn).toBeEnabled();

    const [revokeRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/organizations/my/invite-links/") &&
          res.request().method() === "DELETE",
        { timeout: 10000 },
      ),
      confirmRevokeBtn.click(),
    ]);
    expect(revokeRes.status()).toBe(200);

    await expect(
      page.locator("[data-sonner-toast], div[role='status']").first(),
    ).toBeVisible({ timeout: 8000 });
  });

  test("Case 3: Member sees 403 barrier on /settings/roles and /settings/members/invitations", async ({
    memberPage: page,
  }) => {
    await page.goto("/settings/roles");
    await expect(
      page.locator("[role='alert']:has(svg.lucide-shield-alert)").first(),
    ).toBeVisible({ timeout: 10000 });

    await page.goto("/settings/members/invitations");
    await expect(
      page.locator("[role='alert']:has(svg.lucide-shield-alert)").first(),
    ).toBeVisible({ timeout: 10000 });

    const apiRes = await page.request.patch(
      "/api/organizations/my/roles/MEMBER/permissions",
      {
        data: {
          permissions: [{ permission: "org:manage_roles", granted: true }],
        },
      },
    );
    expect(apiRes.status()).toBe(403);
  });
});
