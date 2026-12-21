import type {
  Browser,
  BrowserContext,
  Cookie,
  Page,
  Response,
} from "@playwright/test";
import type {
  DeviceProfile,
  DynamicAuditIds,
  LocaleCode,
  ThemeMode,
} from "./profiles.ts";
import type { AuditHealthTelemetry } from "./reporter.ts";

export interface AuthConfig {
  baseUrl: string;
  email: string;
  password: string;
}

export interface DeviceCapabilityGroup {
  key: "desktop" | "tablet" | "mobile";
  isMobile: boolean;
  hasTouch: boolean;
  defaultScaleFactor: number;
  defaultViewport: { width: number; height: number };
  profiles: DeviceProfile[];
}

export function groupProfilesByCapability(
  profiles: readonly DeviceProfile[],
): DeviceCapabilityGroup[] {
  const map = new Map<DeviceCapabilityGroup["key"], DeviceCapabilityGroup>();
  for (const p of profiles) {
    const key: DeviceCapabilityGroup["key"] = p.isMobile
      ? "mobile"
      : p.hasTouch
        ? "tablet"
        : "desktop";
    const existing = map.get(key);
    if (existing) {
      existing.profiles.push(p);
    } else {
      map.set(key, {
        key,
        isMobile: p.isMobile,
        hasTouch: p.hasTouch,
        defaultScaleFactor: p.deviceScaleFactor,
        defaultViewport: { width: p.width, height: p.height },
        profiles: [p],
      });
    }
  }
  return Array.from(map.values());
}

export function parseSetCookies(headers: string[], url: string): Cookie[] {
  const hostname = new URL(url).hostname;
  const cookies: Cookie[] = [];
  for (const raw of headers) {
    const parts = raw.split(";").map((p) => p.trim());
    const eq = parts[0].indexOf("=");
    if (eq <= 0) continue;
    const name = parts[0].slice(0, eq);
    const value = parts[0].slice(eq + 1);
    cookies.push({
      name,
      value,
      domain: hostname,
      path: "/",
      expires: -1,
      httpOnly: parts.some((p) => p.toLowerCase() === "httponly"),
      secure: parts.some((p) => p.toLowerCase() === "secure"),
      sameSite: "Lax",
    });
  }
  return cookies;
}

async function fetchJson<T>(
  url: string,
  cookieHeader: string,
): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: cookieHeader ? { Cookie: cookieHeader } : undefined,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function loginForCookies(auth: AuthConfig): Promise<Cookie[]> {
  const loginRes = await fetch(`${auth.baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: auth.email, password: auth.password }),
    signal: AbortSignal.timeout(15000),
  });

  if (!loginRes.ok) {
    throw new Error(
      `Login failed against ${auth.baseUrl}/api/auth/login (HTTP ${loginRes.status})`,
    );
  }

  const rawSetCookies =
    typeof loginRes.headers.getSetCookie === "function"
      ? loginRes.headers.getSetCookie()
      : [];
  return parseSetCookies(rawSetCookies, auth.baseUrl);
}

export async function loginAndDiscoverIds(
  auth: AuthConfig,
): Promise<{ authCookies: Cookie[]; ids: DynamicAuditIds }> {
  const authCookies = await loginForCookies(auth);
  const cookieHeader = authCookies
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  const jobs = await fetchJson<{
    data?: Array<{ id: string; slug?: string | null; status?: string }>;
  }>(`${auth.baseUrl}/api/jobs?limit=20&status=PUBLISHED`, cookieHeader);
  const candidates = await fetchJson<{ data?: Array<{ id: string }> }>(
    `${auth.baseUrl}/api/candidates?limit=5`,
    cookieHeader,
  );
  const applications = await fetchJson<{ data?: Array<{ id: string }> }>(
    `${auth.baseUrl}/api/applications?limit=5`,
    cookieHeader,
  );
  const links = await fetchJson<{ data?: Array<{ id: string }> }>(
    `${auth.baseUrl}/api/sourcing/links?limit=5`,
    cookieHeader,
  );
  const me = await fetchJson<{ organization?: { slug?: string } }>(
    `${auth.baseUrl}/api/auth/me`,
    cookieHeader,
  );
  const publicJobsResp = await fetchJson<{
    data?: Array<{
      id: string;
      slug?: string | null;
      title?: string;
      organization?: { slug?: string };
    }>;
  }>(`${auth.baseUrl}/api/jobs/public?limit=20`, "");

  const firstJob = jobs?.data?.[0] ?? null;
  const orgSlug = me?.organization?.slug ?? null;
  const publicJobs = Array.isArray(publicJobsResp?.data)
    ? publicJobsResp.data
    : [];
  const matchingPub =
    (orgSlug
      ? publicJobs.find((j) => j.organization?.slug === orgSlug)
      : undefined) ??
    publicJobs[0] ??
    null;

  return {
    authCookies,
    ids: {
      jobId: firstJob?.id ?? null,
      candidateId: candidates?.data?.[0]?.id ?? null,
      applicationId: applications?.data?.[0]?.id ?? null,
      trackingLinkId: links?.data?.[0]?.id ?? null,
      orgSlug,
      publicJobSlug: matchingPub?.slug || matchingPub?.id || null,
    },
  };
}

export function makePrefCookies(
  baseUrl: string,
  locale: LocaleCode,
  theme: ThemeMode,
): Cookie[] {
  const hostname = new URL(baseUrl).hostname;
  return [
    {
      name: "NEXT_LOCALE",
      value: locale,
      domain: hostname,
      path: "/",
      expires: -1,
      httpOnly: false,
      secure: false,
      sameSite: "Lax",
    },
    {
      name: "haihire_theme",
      value: theme,
      domain: hostname,
      path: "/",
      expires: -1,
      httpOnly: false,
      secure: false,
      sameSite: "Lax",
    },
    {
      name: "haihire_resolved_theme",
      value: theme,
      domain: hostname,
      path: "/",
      expires: -1,
      httpOnly: false,
      secure: false,
      sameSite: "Lax",
    },
  ];
}

export async function createCapabilityContext(
  browser: Browser,
  baseUrl: string,
  locale: LocaleCode,
  initialTheme: ThemeMode,
  group: DeviceCapabilityGroup,
  extraCookies: Cookie[],
): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: group.defaultViewport,
    deviceScaleFactor: group.defaultScaleFactor,
    isMobile: group.isMobile,
    hasTouch: group.hasTouch,
    colorScheme: initialTheme,
    locale: locale === "vi" ? "vi-VN" : "en-US",
  });

  await context.addCookies([
    ...makePrefCookies(baseUrl, locale, initialTheme),
    ...extraCookies,
  ]);
  await context.addInitScript(
    "globalThis.__name = globalThis.__name || ((target) => target);",
  );
  await context.addInitScript(
    ({ loc, thm }) => {
      try {
        window.localStorage.setItem("theme", thm);
        window.localStorage.setItem("haihire_locale", loc);
      } catch {
        // Ignore storage errors
      }
    },
    { loc: locale, thm: initialTheme },
  );
  return context;
}

export async function applyDeviceMetrics(
  ctx: BrowserContext,
  page: Page,
  device: DeviceProfile,
): Promise<void> {
  await page.setViewportSize({ width: device.width, height: device.height });
  try {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: device.width,
      height: device.height,
      deviceScaleFactor: device.deviceScaleFactor,
      mobile: device.isMobile,
    });
    await cdp.detach();
  } catch {
    // Non-Chromium or CDP-restricted environments keep viewport-only emulation.
  }
}

export async function waitForPageReady(page: Page): Promise<void> {
  await page
    .waitForLoadState("domcontentloaded", { timeout: 15000 })
    .catch(() => {});
  await page
    .waitForFunction(
      () => {
        const text = document.body?.innerText || "";
        if (
          text.includes("Đang tải dữ liệu...") ||
          text.includes("Loading data...")
        ) {
          return false;
        }
        const skeletons = document.querySelectorAll(
          'main [data-slot="skeleton"], main .animate-pulse',
        );
        return skeletons.length === 0;
      },
      undefined,
      { timeout: 6000 },
    )
    .catch(() => {});
  await page.waitForTimeout(250);
}

export async function applyThemeLive(
  page: Page,
  theme: ThemeMode,
): Promise<void> {
  await page.emulateMedia({ colorScheme: theme });
  await page.evaluate((thm) => {
    const d = document.documentElement;
    if (thm === "dark") {
      d.classList.add("dark");
      d.classList.remove("light");
    } else {
      d.classList.remove("dark");
      d.classList.add("light");
    }
    d.style.colorScheme = thm;
    try {
      window.localStorage.setItem("theme", thm);
    } catch {
      // Ignore storage errors
    }
  }, theme);
  await page.waitForTimeout(180);
}

export async function navigateWithGuards(
  page: Page,
  ctx: BrowserContext,
  opts: {
    auth: AuthConfig;
    url: string;
    expectAuth: boolean;
    allowOnboarding?: boolean;
    health: AuditHealthTelemetry;
    pageErrors: string[];
  },
): Promise<boolean> {
  const attemptLoad = async (): Promise<{
    saw429: boolean;
    saw5xx: boolean;
  }> => {
    let saw429 = false;
    let saw5xx = false;
    const onResponse = (res: Response) => {
      const status = res.status();
      if (status === 429) saw429 = true;
      if (status >= 500 && status < 600) saw5xx = true;
    };
    const onPageError = (err: Error) => {
      opts.pageErrors.push(`pageerror: ${err.message.slice(0, 120)}`);
    };
    page.on("response", onResponse);
    page.on("pageerror", onPageError);
    try {
      await page
        .goto(opts.url, { waitUntil: "domcontentloaded", timeout: 20000 })
        .catch(() => {});
      await waitForPageReady(page);
    } finally {
      page.off("response", onResponse);
      page.off("pageerror", onPageError);
    }
    return { saw429, saw5xx };
  };

  let res = await attemptLoad();
  if (res.saw429) {
    opts.health.rateLimitRetries += 1;
    console.warn(
      `[audit] HTTP 429 on ${opts.url}; sleeping 30s and retrying once...`,
    );
    await page.waitForTimeout(30000);
    res = await attemptLoad();
  }
  if (res.saw5xx) opts.health.http5xxCount += 1;

  if (opts.expectAuth && !opts.allowOnboarding) {
    let curPath = "";
    try {
      curPath = new URL(page.url()).pathname;
    } catch {
      curPath = "";
    }
    if (curPath.startsWith("/auth/")) {
      opts.health.authRedirects += 1;
      console.warn(
        `[audit] Auth redirect detected (${curPath}) for ${opts.url}; re-logging in...`,
      );
      const freshCookies = await loginForCookies(opts.auth);
      await ctx.addCookies(freshCookies);
      res = await attemptLoad();
      if (res.saw429) {
        opts.health.rateLimitRetries += 1;
        await page.waitForTimeout(30000);
        res = await attemptLoad();
      }
      if (res.saw5xx) opts.health.http5xxCount += 1;
      try {
        curPath = new URL(page.url()).pathname;
      } catch {
        curPath = "";
      }
      if (curPath.startsWith("/auth/")) {
        console.error(
          `[audit] STILL redirected to ${curPath} after re-login for ${opts.url}`,
        );
        return false;
      }
    }
  }
  return true;
}

export function deviceGroupOf(
  deviceId: string,
): "laptop" | "tablet" | "mobile" {
  if (deviceId.startsWith("pad-")) return "tablet";
  if (deviceId.startsWith("s25-")) return "mobile";
  return "laptop";
}
