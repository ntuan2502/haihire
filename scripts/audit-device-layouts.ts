import fs from "node:fs";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "@playwright/test";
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
  applyDeviceMetrics,
  applyThemeLive,
  createCapabilityContext,
  deviceGroupOf,
  groupProfilesByCapability,
  loginAndDiscoverIds,
  navigateWithGuards,
} from "./device-layout-audit/runner-helpers.ts";
import { buildInteractiveScenarios } from "./device-layout-audit/scenarios.ts";

export interface CliOptions {
  baseUrl: string;
  outDir: string;
  deviceFilter: string[] | null;
  localeFilter: LocaleCode[] | null;
  themeFilter: ThemeMode[] | null;
  email: string;
  password: string;
  maxScreenshots: number;
}

function parseListOption(
  name: string,
  raw: string | undefined,
): string[] | null {
  if (raw === undefined) return null;
  const items = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (items.length === 0) {
    throw new Error(
      `Option --${name} requires at least one comma-separated value.`,
    );
  }
  return items;
}

export function parseCliArgs(argv: string[]): CliOptions {
  const args = new Map<string, string>();
  const knownFlags = new Set([
    "base-url",
    "out",
    "device",
    "locale",
    "theme",
    "email",
    "password",
    "max-screenshots",
  ]);

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      throw new Error(`Unexpected positional argument: ${token}`);
    }
    const eqIdx = token.indexOf("=");
    if (eqIdx > 0) {
      const key = token.slice(2, eqIdx);
      const value = token.slice(eqIdx + 1);
      if (!knownFlags.has(key)) throw new Error(`Unknown option: --${key}`);
      if (!value.trim())
        throw new Error(`Option --${key} requires a non-empty value.`);
      args.set(key, value);
    } else {
      const key = token.slice(2);
      if (!knownFlags.has(key)) throw new Error(`Unknown option: --${key}`);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        throw new Error(`Option --${key} is missing its value.`);
      }
      args.set(key, next);
      i += 1;
    }
  }

  const baseUrl = (
    args.get("base-url") ||
    process.env.PLAYWRIGHT_BASE_URL ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");

  const rawMaxShots = args.get("max-screenshots");
  let maxScreenshots = 80;
  if (rawMaxShots !== undefined) {
    if (!/^\d+$/.test(rawMaxShots.trim())) {
      throw new Error(
        `Option --max-screenshots must be a non-negative integer (received "${rawMaxShots}").`,
      );
    }
    maxScreenshots = Number.parseInt(rawMaxShots.trim(), 10);
  }

  return {
    baseUrl,
    outDir: args.get("out") || path.resolve("tmp/device-layout-audit"),
    deviceFilter: parseListOption("device", args.get("device")),
    localeFilter: parseListOption("locale", args.get("locale")) as
      LocaleCode[] | null,
    themeFilter: parseListOption("theme", args.get("theme")) as
      ThemeMode[] | null,
    email: args.get("email") || "admin@tun.io.vn",
    password: args.get("password") || "dev-seed-password-2026",
    maxScreenshots,
  };
}

export function resolveAuditSelection(opts: CliOptions): {
  profiles: DeviceProfile[];
  locales: LocaleCode[];
  themes: ThemeMode[];
} {
  const validDeviceIds = new Set(DEVICE_PROFILES.map((p) => p.id));
  if (opts.deviceFilter) {
    const unknown = opts.deviceFilter.filter((id) => !validDeviceIds.has(id));
    if (unknown.length > 0) {
      throw new Error(
        `Unknown --device value(s): ${unknown.join(", ")}. Valid: ${Array.from(validDeviceIds).join(", ")}`,
      );
    }
  }
  const validLocales = new Set<string>(LOCALES);
  if (opts.localeFilter) {
    const unknown = opts.localeFilter.filter((l) => !validLocales.has(l));
    if (unknown.length > 0) {
      throw new Error(
        `Unknown --locale value(s): ${unknown.join(", ")}. Valid: ${LOCALES.join(", ")}`,
      );
    }
  }
  const validThemes = new Set<string>(THEMES);
  if (opts.themeFilter) {
    const unknown = opts.themeFilter.filter((t) => !validThemes.has(t));
    if (unknown.length > 0) {
      throw new Error(
        `Unknown --theme value(s): ${unknown.join(", ")}. Valid: ${THEMES.join(", ")}`,
      );
    }
  }

  const profiles = DEVICE_PROFILES.filter(
    (p) => !opts.deviceFilter || opts.deviceFilter.includes(p.id),
  );
  const locales = LOCALES.filter(
    (l) => !opts.localeFilter || opts.localeFilter.includes(l),
  );
  const themes = THEMES.filter(
    (t) => !opts.themeFilter || opts.themeFilter.includes(t),
  );

  if (profiles.length === 0 || locales.length === 0 || themes.length === 0) {
    throw new Error(
      "Audit selection resolved to zero device/locale/theme combinations.",
    );
  }
  return { profiles, locales, themes };
}

export async function runWithNavigationGuard(
  navigate: () => Promise<boolean>,
  onLoaded: () => Promise<void>,
  health: Pick<AuditHealthTelemetry, "navigationFailures">,
): Promise<boolean> {
  const loaded = await navigate();
  if (!loaded) {
    health.navigationFailures += 1;
    return false;
  }
  await onLoaded();
  return true;
}

async function main(): Promise<void> {
  const startedAt = Date.now();
  const opts = parseCliArgs(process.argv.slice(2));
  const { profiles, locales, themes } = resolveAuditSelection(opts);
  const capabilityGroups = groupProfilesByCapability(profiles);
  const shotsDir = path.join(opts.outDir, "screenshots");
  fs.mkdirSync(shotsDir, { recursive: true });

  const totalCombos = profiles.length * locales.length * themes.length;
  console.log(
    `[audit] Target=${opts.baseUrl} | Profiles=${profiles.length} (${capabilityGroups.length} capability groups) | Locales=${locales.length} | Themes=${themes.length} | Combos=${totalCombos}`,
  );
  const auth = {
    baseUrl: opts.baseUrl,
    email: opts.email,
    password: opts.password,
  };
  const { authCookies, ids } = await loginAndDiscoverIds(auth);
  const { routes, skippedRoutes } = buildRouteCatalog(ids);
  const { scenarios, skippedScenarios } = buildInteractiveScenarios(ids);

  console.log(
    `[audit] Discovered IDs: org=${ids.orgSlug ?? "none"}, job=${ids.jobId?.slice(0, 8) ?? "none"}, pubJob=${ids.publicJobSlug ?? "none"}`,
  );
  console.log(
    `[audit] Routes=${routes.length} (skipped=${skippedRoutes.length}) | Scenarios=${scenarios.length} (skipped=${skippedScenarios.length})`,
  );

  const browser = await chromium.launch({ headless: true });
  const occurrences: AuditOccurrence[] = [];
  const checksByDevice = new Map<string, number>();
  const capturedShotKeys = new Set<string>();
  const health: AuditHealthTelemetry = {
    rateLimitRetries: 0,
    authRedirects: 0,
    navigationFailures: 0,
    http5xxCount: 0,
    scenariosActivated: 0,
    scenariosTotal: scenarios.length * locales.length * capabilityGroups.length,
    skippedRoutes,
    skippedScenarios,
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
    ctx: BrowserContext,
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
      await applyDeviceMetrics(ctx, page, device);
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
      for (const group of capabilityGroups) {
        const authCtx = await createCapabilityContext(
          browser,
          opts.baseUrl,
          locale,
          initialTheme,
          group,
          authCookies,
        );
        const guestCtx = await createCapabilityContext(
          browser,
          opts.baseUrl,
          locale,
          initialTheme,
          group,
          [],
        );
        const authPage = await authCtx.newPage();
        const guestPage = await guestCtx.newPage();

        try {
          console.log(
            `[audit] === Locale=${locale} | Group=${group.key} (${routes.length} routes, ${scenarios.length} scenarios) ===`,
          );
          for (const route of routes) {
            const isAuthed = route.auth === "authenticated";
            const page = isAuthed ? authPage : guestPage;
            const ctx = isAuthed ? authCtx : guestCtx;
            const pageErrors: string[] = [];
            await applyDeviceMetrics(ctx, page, group.profiles[0]);

            const ok = await runWithNavigationGuard(
              () =>
                navigateWithGuards(page, ctx, {
                  auth,
                  url: `${opts.baseUrl}${route.path}`,
                  expectAuth: isAuthed,
                  allowOnboarding: route.id === "auth-onboarding",
                  health,
                  pageErrors,
                }),
              () =>
                sweepProfilesAndThemes(ctx, page, group.profiles, {
                  locale,
                  routeId: route.id,
                  path: route.path,
                  scenario: "default",
                  testCase: route.testCase,
                  isKanbanScrollExpected: route.id === "jobs-pipeline",
                  pageErrors,
                }),
              health,
            );
            if (!ok)
              console.warn(
                `[skip] route ${route.id} [${locale}/${group.key}] navigation failed`,
              );
          }

          for (const sc of scenarios) {
            const pageErrors: string[] = [];
            await applyDeviceMetrics(authCtx, authPage, group.profiles[0]);

            await runWithNavigationGuard(
              () =>
                navigateWithGuards(authPage, authCtx, {
                  auth,
                  url: `${opts.baseUrl}${sc.path}`,
                  expectAuth: true,
                  health,
                  pageErrors,
                }),
              async () => {
                const active = await sc.setup(authPage).catch(() => false);
                if (!active) {
                  console.log(
                    `[skip] scenario ${sc.id} [${locale}/${group.key}] not activated`,
                  );
                  return;
                }
                health.scenariosActivated += 1;
                await authPage.waitForTimeout(200);
                await sweepProfilesAndThemes(
                  authCtx,
                  authPage,
                  group.profiles,
                  {
                    locale,
                    routeId: sc.routeId,
                    path: sc.path,
                    scenario: sc.id,
                    testCase: sc.testCase,
                    isKanbanScrollExpected: Boolean(sc.isKanbanScrollExpected),
                    pageErrors,
                  },
                );
              },
              health,
            );
          }
          console.log(`[done] locale=${locale} group=${group.key}`);
        } finally {
          await authCtx.close().catch(() => {});
          await guestCtx.close().catch(() => {});
        }
      }
    }
  } finally {
    await browser.close().catch(() => {});
  }

  const durationSec = (Date.now() - startedAt) / 1000;
  const grouped = deduplicateFindings(occurrences);
  const deviceRows = buildDeviceSummary(profiles, checksByDevice, occurrences);
  const jsonPath = path.join(opts.outDir, "audit-report.json");
  fs.writeFileSync(
    jsonPath,
    JSON.stringify(
      {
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
      },
      null,
      2,
    ),
    "utf8",
  );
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
    `[audit] Health: rateLimitRetries=${health.rateLimitRetries}, authRedirects=${health.authRedirects}, navigationFailures=${health.navigationFailures}, http5xxCount=${health.http5xxCount}, scenariosActivated=${health.scenariosActivated}/${health.scenariosTotal}`,
  );
  console.log(
    `[audit] Grouped findings: P0=${grouped.filter((g) => g.severity === "P0").length}, P1=${grouped.filter((g) => g.severity === "P1").length}, P2=${grouped.filter((g) => g.severity === "P2").length}`,
  );
  console.log(`[audit] Summary: ${summaryPath}`);
}

const isDirectEntry =
  Boolean(process.argv[1]) &&
  path.basename(process.argv[1]) === "audit-device-layouts.ts";

if (isDirectEntry) {
  main().catch((err: unknown) => {
    console.error("[audit] Fatal error:", err);
    process.exit(1);
  });
}
