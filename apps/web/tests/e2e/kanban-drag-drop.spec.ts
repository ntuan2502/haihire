import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

const DEMO_EMAIL = "admin@tun.io.vn";
const DEMO_PASSWORD =
  process.env.DEMO_SEED_PASSWORD ||
  process.env.NEXT_PUBLIC_DEMO_SEED_PASSWORD ||
  "dev-seed-password-2026";

test.describe("Kanban Drag and Drop E2E Flow", () => {
  let fixtureJobId: string | undefined;
  let fixtureCandidateId: string | undefined;
  test.afterEach(async ({ page }) => {
    if (fixtureJobId) {
      expect(
        (await page.request.delete(`/api/jobs/${fixtureJobId}`)).ok(),
      ).toBe(true);
      fixtureJobId = undefined;
    }
    if (fixtureCandidateId) {
      expect(
        (
          await page.request.delete(`/api/candidates/${fixtureCandidateId}`)
        ).ok(),
      ).toBe(true);
      fixtureCandidateId = undefined;
    }
  });
  test("drag APPLIED -> SCREENING succeeds, drag SCREENING -> APPLIED triggers toast error and blocks API", async ({
    page,
  }) => {
    // 1. Login to obtain session
    await page.goto("/auth/login", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/dashboard|\/auth\/login/);
    await expect(page.locator('form[data-hydrated="true"]')).toBeVisible({
      timeout: 10000,
    });

    await page.locator('input[type="email"]').fill(DEMO_EMAIL);
    await page.locator('input[type="password"]').fill(DEMO_PASSWORD);
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });

    // Each attempt owns its fixture instead of consuming shared seed candidates.
    const uniqueId = randomUUID();
    const jobResponse = await page.request.post("/api/jobs", {
      data: {
        title: `Kanban ${uniqueId}`,
        department: "Engineering",
        location: "Remote",
        description: "Kanban regression fixture",
        status: "PUBLISHED",
      },
    });
    expect(jobResponse.ok()).toBe(true);
    fixtureJobId = ((await jobResponse.json()) as { id: string }).id;
    const email = `kanban-${uniqueId}@example.com`;
    const candidateResponse = await page.request.post("/api/candidates", {
      data: { firstName: "Kanban", lastName: "Fixture", email },
    });
    expect(candidateResponse.ok()).toBe(true);
    fixtureCandidateId = ((await candidateResponse.json()) as { id: string })
      .id;
    const applyResponse = await page.request.post("/api/applications/apply", {
      data: {
        jobId: fixtureJobId,
        candidateEmail: email,
        firstName: "Kanban",
        lastName: "Fixture",
        privacyConsent: true,
      },
    });
    expect(applyResponse.ok()).toBe(true);
    await page.goto(`/jobs/${fixtureJobId}/pipeline?stage=APPLIED`);

    // Ensure stage pill for APPLIED and SCREENING are visible
    const appliedPill = page.locator('[data-testid="stage-pill-APPLIED"]');
    const screeningPill = page.locator('[data-testid="stage-pill-SCREENING"]');
    await expect(appliedPill).toBeVisible({ timeout: 10000 });
    await expect(screeningPill).toBeVisible({ timeout: 10000 });

    // Find candidate card in APPLIED stage
    const candidateCard = page
      .locator('[data-testid^="candidate-card-"]')
      .first();
    await expect(candidateCard).toBeVisible({ timeout: 10000 });

    const cardTestId = await candidateCard.getAttribute("data-testid");
    expect(cardTestId).toBeTruthy();
    const candidateId = cardTestId!.replace("candidate-card-", "");

    // Monitor API network requests to detect stage update calls
    const apiStageUpdates: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      const method = req.method();
      if (
        (method === "PATCH" || method === "PUT" || method === "POST") &&
        url.includes("/stage")
      ) {
        apiStageUpdates.push(`${method} ${url}`);
      }
    });

    // 3. Test VALID transition: APPLIED -> SCREENING via HTML5 drag-and-drop
    const [stageRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/stage") && res.request().method() === "PATCH",
        { timeout: 10000 },
      ),
      page.evaluate(
        ({ cardId, fromStage, toStage }) => {
          const source = document.querySelector(
            `[data-testid="candidate-card-${cardId}"]`,
          );
          const target = document.querySelector(
            `[data-testid="stage-pill-${toStage}"]`,
          );
          if (!source || !target) {
            throw new Error(`Drag source or target not found: ${cardId}`);
          }

          const dt = new DataTransfer();
          dt.setData(
            "application/json",
            JSON.stringify({ id: cardId, stage: fromStage }),
          );
          dt.setData("text/plain", cardId);

          source.dispatchEvent(
            new DragEvent("dragstart", {
              bubbles: true,
              cancelable: true,
              dataTransfer: dt,
            }),
          );
          target.dispatchEvent(
            new DragEvent("dragover", {
              bubbles: true,
              cancelable: true,
              dataTransfer: dt,
            }),
          );
          target.dispatchEvent(
            new DragEvent("drop", {
              bubbles: true,
              cancelable: true,
              dataTransfer: dt,
            }),
          );
          source.dispatchEvent(
            new DragEvent("dragend", {
              bubbles: true,
              cancelable: true,
              dataTransfer: dt,
            }),
          );
        },
        { cardId: candidateId, fromStage: "APPLIED", toStage: "SCREENING" },
      ),
    ]);
    expect(stageRes.ok()).toBe(true);

    // Wait for the mutation to settle and UI counts + success toast to update before next drag
    await expect.poll(() => apiStageUpdates.length).toBeGreaterThanOrEqual(1);
    await expect(screeningPill).toContainText("1", { timeout: 10000 });
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({
      timeout: 10000,
    });

    // 4. Switch to SCREENING stage tab and find the moved candidate
    await screeningPill.click();

    const candidateInScreening = page.locator(
      `[data-testid="candidate-card-${candidateId}"]`,
    );
    await expect(candidateInScreening).toBeVisible({ timeout: 10000 });

    // Clear recorded API stage updates before testing invalid transition
    const countBeforeInvalid = apiStageUpdates.length;

    // 5. Test INVALID transition: SCREENING -> APPLIED (prohibited by state machine)
    await page.evaluate(
      ({ cardId, fromStage, toStage }) => {
        const source = document.querySelector(
          `[data-testid="candidate-card-${cardId}"]`,
        );
        const target = document.querySelector(
          `[data-testid="stage-pill-${toStage}"]`,
        );
        if (!source || !target) {
          throw new Error(
            `Drag source or target not found for invalid transition`,
          );
        }

        const dt = new DataTransfer();
        dt.setData(
          "application/json",
          JSON.stringify({ id: cardId, stage: fromStage }),
        );
        dt.setData("text/plain", cardId);

        source.dispatchEvent(
          new DragEvent("dragstart", {
            bubbles: true,
            cancelable: true,
            dataTransfer: dt,
          }),
        );
        target.dispatchEvent(
          new DragEvent("dragover", {
            bubbles: true,
            cancelable: true,
            dataTransfer: dt,
          }),
        );
        target.dispatchEvent(
          new DragEvent("drop", {
            bubbles: true,
            cancelable: true,
            dataTransfer: dt,
          }),
        );
        source.dispatchEvent(
          new DragEvent("dragend", {
            bubbles: true,
            cancelable: true,
            dataTransfer: dt,
          }),
        );
      },
      { cardId: candidateId, fromStage: "SCREENING", toStage: "APPLIED" },
    );

    // 6. Verify toast error appears
    const errorToastLocator = page
      .locator("[data-sonner-toast], [role='alert'], [role='status']")
      .filter({
        hasText: /Không thể chuyển|Cannot move|Cannot transition/i,
      });
    await expect(errorToastLocator.first()).toBeVisible({ timeout: 5000 });

    // 7. Verify API NOT called for invalid transition
    expect(apiStageUpdates.length).toBe(countBeforeInvalid);
  });
});
