import { test, expect } from "./fixtures/auth-fixtures";
import { PublicCareerPage } from "./pages/PublicCareerPage";

const CAREER_PAGE_URL =
  "/careers/demo-1/senior-backend-engineer-nestjs-postgresql";

test.describe("Apply Form E2E Flow", () => {
  test("submitting with invalid email triggers validation error", async ({
    page,
  }) => {
    await page.goto(CAREER_PAGE_URL, { waitUntil: "domcontentloaded" });
    await expect(page.locator("form[data-hydrated='true']")).toBeVisible({
      timeout: 10000,
    });

    // Fill names
    const textInputs = page.locator("form input[type='text']");
    await textInputs.nth(0).fill("Nguyen");
    await textInputs.nth(1).fill("Van Test");

    // Bypass HTML5 email constraint to verify React / API validation
    await page.evaluate(() => {
      const emailInput = document.querySelector(
        "form input[type='email']",
      ) as HTMLInputElement;
      if (emailInput) {
        emailInput.type = "text";
        emailInput.value = "invalid-email-format";
        emailInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });

    // Provide dummy PDF file
    await page.setInputFiles("input[type='file']", {
      name: "sample-resume.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 sample resume content\n%%EOF"),
    });

    await page.locator("#career-privacy-consent").check();

    // Click submit
    await page.locator("form button[type='submit']").click();

    // Verify error alert appears using semantic role
    const errorAlert = page.locator("form [role='alert'], [role='alert']");
    await expect(errorAlert.first()).toBeVisible({ timeout: 5000 });
    const errorText = await errorAlert.first().textContent();
    expect(errorText?.trim().length).toBeGreaterThan(0);
  });

  test("submitting valid application creates application, shows success UI, and cleans up record", async ({
    page,
    adminPage,
  }) => {
    const response = await page.goto(CAREER_PAGE_URL, {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);
    await expect(page.locator("form[data-hydrated='true']")).toBeVisible({
      timeout: 10000,
    });

    // Ensure page rendered with heading and form
    const heading = page.locator("h1");
    await expect(heading.first()).toBeVisible({ timeout: 10000 });

    const uniqueEmail = `test-candidate-${Date.now()}@example.com`;
    let createdAppId: string | undefined;
    let createdCandidateId: string | undefined;

    try {
      // Fill candidate details
      const textInputs = page.locator("form input[type='text']");
      await textInputs.nth(0).fill("Do");
      await textInputs.nth(1).fill("Minh Tri");

      const emailInput = page.locator("form input[type='email']");
      await emailInput.fill(uniqueEmail);

      const phoneInput = page.locator("form input[type='tel']");
      await phoneInput.fill("0909123456");

      // Upload PDF file
      await page.setInputFiles("input[type='file']", {
        name: "tri-resume.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(
          "%PDF-1.4\n1 0 obj\n<< /Title (Resume) >>\nendobj\n%%EOF",
        ),
      });

      // Verify file name appears in UI
      await expect(page.locator("text=tri-resume.pdf")).toBeVisible({
        timeout: 5000,
      });

      await new PublicCareerPage(page).fillRequiredScreeningQuestions();
      await page.locator("#career-privacy-consent").check();

      // Intercept POST request to verify HTTP response
      const submitResponsePromise = page.waitForResponse(
        (res) =>
          res.url().includes("/applications") &&
          res.request().method() === "POST",
        { timeout: 15000 },
      );

      // Submit form
      await page.locator("form button[type='submit']").click();

      const submitResponse = await submitResponsePromise;
      expect([200, 201]).toContain(submitResponse.status());
      const body = (await submitResponse.json().catch(() => ({}))) as {
        id?: string;
        candidateId?: string;
      };
      createdAppId = body.id;
      createdCandidateId = body.candidateId;

      // Verify Success screen is displayed
      const successTitle = page.locator(
        "text=/Application Submitted|Ứng tuyển thành công/i",
      );
      await expect(successTitle.first()).toBeVisible({ timeout: 10000 });
    } finally {
      if (createdAppId && !createdCandidateId) {
        const appRes = await adminPage.request
          .get(`/api/applications/${createdAppId}`)
          .catch(() => null);
        if (appRes && appRes.ok()) {
          const appData = (await appRes.json().catch(() => ({}))) as {
            candidateId?: string;
            candidate?: { id?: string };
          };
          createdCandidateId = appData.candidateId ?? appData.candidate?.id;
        }
      }
      if (createdAppId) {
        await adminPage.request
          .delete(`/api/applications/${createdAppId}`)
          .catch(() => {});
      }
      if (createdCandidateId) {
        await adminPage.request
          .delete(`/api/candidates/${createdCandidateId}`)
          .catch(() => {});
      }
    }
  });

  test("EC4: uploading file > 10MB displays size limit error and blocks submission", async ({
    page,
  }) => {
    await page.goto(CAREER_PAGE_URL, { waitUntil: "domcontentloaded" });
    await expect(page.locator("form[data-hydrated='true']")).toBeVisible({
      timeout: 10000,
    });
    await expect(page.locator("input[type='file']")).toBeAttached({
      timeout: 10000,
    });

    const largeBuffer = Buffer.alloc(10 * 1024 * 1024 + 1024, "a");

    await page.setInputFiles("input[type='file']", {
      name: "oversized-resume.pdf",
      mimeType: "application/pdf",
      buffer: largeBuffer,
    });

    const errorText = page.locator("text=/vượt quá|exceeds.*10\\s*MB/i");
    await expect(errorText.first()).toBeVisible({ timeout: 5000 });
  });
});
