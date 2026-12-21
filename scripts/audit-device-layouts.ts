import fs from "node:fs";
import path from "node:path";
import { chromium, type Page } from "@playwright/test";
import {
  evaluatePageLayout,
  type AuditOccurrence,
} from "./device-layout-audit/detectors.ts";
import {
  DEVICE_PROFILES,
  LOCALES,
  THEMES,
  buildRouteCatalog,
  type DeviceProfile,
  type LocaleCode,
  type ThemeMode,
} from "./device-layout-audit/profiles.ts";
import {
  buildDeviceSummary,
  deduplicateFindings,
  writeMarkdownSummary,
  type AuditHealthTelemetry,
} from "./device-layout-audit/reporter.ts";
import {
  applyThemeLive,
  createLocaleContext,
  deviceGroupOf,
  loginAndDiscoverIds,
  navigateWithGuards,
} from "./device-layout-audit/runner-helpers.ts";
import { buildInteractiveScenarios } from "./device-layout-audit/scenarios.ts";

interface CliOptions {
  baseUrl: string;
  outDir: string;
  deviceFilter: string[] | null;
  localeFilter: LocaleCode[] | null;
  themeFilter: ThemeMode[] | null;
  email: string;
  password: string;
  maxScreenshots: number;
}

function parseCliArgs(argv: string[]): CliOptions {
  const args = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const eqIdx = token.indexOf("=");
    if (eqIdx > 0) {
      args.set(token.slice(2, eqIdx), token.slice(eqIdx + 1));
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
      args.set(token.slice(2), argv[i + 1]);
      i += 1;
    }
  }

  const baseUrl = (
    args.get("base-url") ||
    process.env.PLAYWRIGHT_BASE_URL ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");

  const parseList = (val?: string) =>
    val
      ? val
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : null;

  return {
    baseUrl,
    outDir: args.get("out") || path.resolve("tmp/device-layout-audit"),
    deviceFilter: parseList(args.get("device")),
    localeFilter: parseList(args.get("locale")) as LocaleCode[] | null,
    themeFilter: parseList(args.get("theme")) as ThemeMode[] | null,
    email: args.get("email") || "admin@tun.io.vn",
    password: args.get("password") || "dev-seed-password-2026",
    maxScreenshots: Math.max(
      0,
      Number.parseInt(args.get("max-screenshots") || "80", 10) || 80,
    ),
  };
}

async function main(): Promise<void> {
  const startedAt = Date.now();
  const opts = parseCliArgs(process.argv.slice(2));
  const shotsDir = path.join(opts.outDir, "screenshots");
  fs.mkdirSync(shotsDir, { recursive: true });

  const profiles = DEVICE_PROFILES.filter(
    (p) => !opts.deviceFilter || opts.deviceFilter.includes(p.id),
  );
  const locales = LOCALES.filter(
    (l) => !opts.localeFilter || opts.localeFilter.includes(l),
  );
  const themes = THEMES.filter(
    (t) => !opts.themeFilter || opts.themeFilter.includes(t),
  );
  const totalCombos = profiles.length * locales.length * themes.length;

  console.log(
    `[audit] Target=${opts.baseUrl} | Profiles=${profiles.length} | Locales=${locales.length} | Themes=${themes.length} | Combos=${totalCombos}`,
  );
  const auth = {
    baseUrl: opts.baseUrl,
    email: opts.email,
    password: opts.password,
  };
  const { authCookies, ids } = await loginAndDiscoverIds(auth);
  const routes = buildRouteCatalog(ids);
  const scenarios = buildInteractiveScenarios(ids);
  console.log(
    `[audit] Discovered IDs: org=${ids.orgSlug}, job=${ids.jobId.slice(0, 8)}, pubJob=${ids.publicJobSlug}`,
  );
  console.log(
    `[audit] Routes=${routes.length} | Scenarios=${scenarios.length} (sequential locale sweep)`,
  );

  const browser = await chromium.launch({ headless: true });
  const occurrences: AuditOccurrence[] = [];
  const checksByDevice = new Map<string, number>();
  const capturedShotKeys = new Set<string>();
  const health: AuditHealthTelemetry = {
    rateLimitRetries: 0,
    authRedirects: 0,
    http5xxCount: 0,
    scenariosActivated: 0,
    scenariosTotal: scenarios.length * locales.length,
  };
  let shotCount = 0;
  let totalChecks = 0;

  const maybeScreenshot = async (
    page: Page,
    device: DeviceProfile,
    locale: LocaleCode,
    theme: ThemeMode,
    routeId: string,
    scenario: string,
    severity: "P0" | "P1" | "P2",
    type: string,
  ): Promise<string | undefined> => {
    if (severity === "P2" || shotCount >= opts.maxScreenshots) return undefined;
    const grp = deviceGroupOf(device.id);
    const shotKey = `${severity}::${type}::${routeId}::${scenario}::${grp}`;
    if (capturedShotKeys.has(shotKey)) return undefined;
    capturedShotKeys.add(shotKey);
    shotCount += 1;
    const safeName =
      `${severity}_${type}_${routeId}_${scenario}_${device.id}_${locale}_${theme}.png`.replace(
        /[^a-zA-Z0-9._-]/g,
        "_",
      );
    const fullPath = path.join(shotsDir, safeName);
    await page.screenshot({ path: fullPath, fullPage: false }).catch(() => {});
    return fs.existsSync(fullPath) ? fullPath : undefined;
  };

  const sweepProfilesAndThemes = async (
    page: Page,
    targetProfiles: readonly DeviceProfile[],
    meta: {
      locale: LocaleCode;
      routeId: string;
      path: string;
      scenario: string;
      testCase: string;
      isKanbanScrollExpected: boolean;
      pageErrors: string[];
    },
  ): Promise<void> => {
    for (const device of targetProfiles) {
      await page.setViewportSize({
        width: device.width,
        height: device.height,
      });
      await page.waitForTimeout(120);

      for (const theme of themes) {
        await applyThemeLive(page, theme);
        const findings = await evaluatePageLayout(page, {
          device,
          theme,
          isKanbanScrollExpected: meta.isKanbanScrollExpected,
        });

        for (const errMsg of meta.pageErrors) {
          findings.push({
            severity: "P2",
            type: "runtime-error",
            detail: errMsg,
          });
        }

        totalChecks += 1;
        checksByDevice.set(device.id, (checksByDevice.get(device.id) ?? 0) + 1);

        for (const finding of findings) {
          const shotPath = await maybeScreenshot(
            page,
            device,
            meta.locale,
            theme,
            meta.routeId,
            meta.scenario,
            finding.severity,
            finding.type,
          );
          occurrences.push({
            routeId: meta.routeId,
            path: meta.path,
            scenario: meta.scenario,
            testCase: meta.testCase,
            deviceId: device.id,
            deviceLabel: device.label,
            viewport: `${device.width}x${device.height}`,
            locale: meta.locale,
            theme,
            finding,
            screenshotPath: shotPath,
          });
        }
      }
    }
  };

  try {
    for (const locale of locales) {
      const initialTheme: ThemeMode = themes[0] ?? "light";
      const authCtx = await createLocaleContext(
        browser,
        opts.baseUrl,
        locale,
        initialTheme,
        authCookies,
      );
      const guestCtx = await createLocaleContext(
        browser,
        opts.baseUrl,
        locale,
        initialTheme,
        [],
      );
      const authPage = await authCtx.newPage();
      const guestPage = await guestCtx.newPage();

      try {
        console.log(
          `[audit] === Locale: ${locale} (${routes.length} routes) ===`,
        );
        for (const route of routes) {
          const isAuthed = route.auth === "authenticated";
          const page = isAuthed ? authPage : guestPage;
          const ctx = isAuthed ? authCtx : guestCtx;
          const pageErrors: string[] = [];
          await page.setViewportSize({ width: 1536, height: 840 });

          await navigateWithGuards(page, ctx, {
            auth,
            url: `${opts.baseUrl}${route.path}`,
            expectAuth: isAuthed,
            allowOnboarding: route.id === "auth-onboarding",
            health,
            pageErrors,
          });

          await sweepProfilesAndThemes(page, profiles, {
            locale,
            routeId: route.id,
            path: route.path,
            scenario: "default",
            testCase: route.testCase,
            isKanbanScrollExpected: route.id === "jobs-pipeline",
            pageErrors,
          });
        }

        console.log(
          `[audit] === Locale: ${locale} (${scenarios.length} scenarios) ===`,
        );
        for (const sc of scenarios) {
          const pageErrors: string[] = [];
          await authPage.setViewportSize({ width: 1536, height: 840 });
          await navigateWithGuards(authPage, authCtx, {
            auth,
            url: `${opts.baseUrl}${sc.path}`,
            expectAuth: true,
            health,
            pageErrors,
          });

          if (sc.id === "sidebar-collapsed") {
            const desktopProfiles = profiles.filter((p) => p.width >= 768);
            const mobileProfiles = profiles.filter((p) => p.width < 768);
            let activated = false;

            if (
              desktopProfiles.length > 0 &&
              (await sc.setup(authPage).catch(() => false))
            ) {
              activated = true;
              await authPage.waitForTimeout(200);
              await sweepProfilesAndThemes(authPage, desktopProfiles, {
                locale,
                routeId: sc.routeId,
                path: sc.path,
                scenario: sc.id,
                testCase: sc.testCase,
                isKanbanScrollExpected: false,
                pageErrors,
              });
            }
            if (mobileProfiles.length > 0) {
              await authPage.setViewportSize({ width: 412, height: 783 });
              await authPage.waitForTimeout(150);
              if (await sc.setup(authPage).catch(() => false)) {
                activated = true;
                await authPage.waitForTimeout(200);
                await sweepProfilesAndThemes(authPage, mobileProfiles, {
                  locale,
                  routeId: sc.routeId,
                  path: sc.path,
                  scenario: sc.id,
                  testCase: sc.testCase,
                  isKanbanScrollExpected: false,
                  pageErrors,
                });
              }
            }
            if (activated) health.scenariosActivated += 1;
            continue;
          }

          let active = await sc.setup(authPage).catch(() => false);
          if (!active) {
            // Retry once at mobile width for mobile-only triggers
            await authPage.setViewportSize({ width: 412, height: 783 });
            await authPage.waitForTimeout(150);
            active = await sc.setup(authPage).catch(() => false);
          }
          if (!active) {
            console.log(`[skip] scenario ${sc.id} [${locale}] not activated`);
            continue;
          }

          health.scenariosActivated += 1;
          await authPage.waitForTimeout(200);
          await sweepProfilesAndThemes(authPage, profiles, {
            locale,
            routeId: sc.routeId,
            path: sc.path,
            scenario: sc.id,
            testCase: sc.testCase,
            isKanbanScrollExpected: Boolean(sc.isKanbanScrollExpected),
            pageErrors,
          });
        }

        console.log(`[done] locale=${locale}`);
      } finally {
        await authCtx.close().catch(() => {});
        await guestCtx.close().catch(() => {});
      }
    }
  } finally {
    await browser.close().catch(() => {});
  }

  const durationSec = (Date.now() - startedAt) / 1000;
  const grouped = deduplicateFindings(occurrences);
  const deviceRows = buildDeviceSummary(profiles, checksByDevice, occurrences);

  const reportJson = {
    meta: {
      baseUrl: opts.baseUrl,
      totalCombos,
      totalChecks,
      durationSec,
      screenshotsSaved: shotCount,
      health,
    },
    deviceRows,
    grouped,
    occurrences,
  };

  const jsonPath = path.join(opts.outDir, "audit-report.json");
  fs.writeFileSync(jsonPath, JSON.stringify(reportJson, null, 2), "utf8");
  const summaryPath = writeMarkdownSummary(
    opts.outDir,
    { baseUrl: opts.baseUrl, totalCombos, totalChecks, durationSec, health },
    deviceRows,
    grouped,
  );

  console.log(
    `\n[audit] Completed ${totalChecks} checks in ${durationSec.toFixed(1)}s`,
  );
  console.log(
    `[audit] Health: rateLimitRetries=${health.rateLimitRetries}, authRedirects=${health.authRedirects}, http5xxCount=${health.http5xxCount}, scenariosActivated=${health.scenariosActivated}/${health.scenariosTotal}`,
  );
  console.log(
    `[audit] Grouped findings: P0=${grouped.filter((g) => g.severity === "P0").length}, P1=${grouped.filter((g) => g.severity === "P1").length}, P2=${grouped.filter((g) => g.severity === "P2").length}`,
  );
  console.log(`[audit] Report: ${jsonPath}`);
  console.log(`[audit] Summary: ${summaryPath}`);
  console.log(`[audit] Screenshots: ${shotCount} saved in ${shotsDir}`);
}

main().catch((err: unknown) => {
  console.error("[audit] Fatal error:", err);
  process.exit(1);
});
