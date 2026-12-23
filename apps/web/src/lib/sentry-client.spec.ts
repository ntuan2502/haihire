import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetWebSentryForTests,
  captureWebException,
  initWebSentry,
  markWebSentryDisabled,
  setWebSentryUser,
} from "./sentry-client";

const mockBreadcrumbsIntegration = vi.fn((opts: unknown) => ({
  name: "Breadcrumbs",
  opts,
}));

const mockBrowserSentry = {
  init: vi.fn(),
  breadcrumbsIntegration: mockBreadcrumbsIntegration,
  setUser: vi.fn(),
  setTag: vi.fn(),
  withScope: vi.fn((cb: (scope: unknown) => void) => {
    cb({ setTag: vi.fn() });
  }),
  captureException: vi.fn(),
};

vi.mock("@sentry/browser", () => mockBrowserSentry);

describe("web sentry-client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetWebSentryForTests();
    delete process.env.NEXT_PUBLIC_SENTRY_DSN;
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    __resetWebSentryForTests();
    delete process.env.NEXT_PUBLIC_SENTRY_DSN;
    vi.unstubAllGlobals();
  });

  it("no-ops when DSN is empty and discards queued errors once explicitly disabled", async () => {
    const enabled = await initWebSentry({ dsn: null });
    expect(enabled).toBe(false);
    expect(mockBrowserSentry.init).not.toHaveBeenCalled();

    captureWebException(new Error("early before disabled"));
    markWebSentryDisabled();
    await initWebSentry({ dsn: "https://public@sentry.example.com/1" });
    expect(mockBrowserSentry.captureException).not.toHaveBeenCalled();
  });

  it("disables DOM click breadcrumbs, flushes pending errors, and syncs opaque IDs", async () => {
    setWebSentryUser({ id: "u-1", organizationId: "org-1" });
    captureWebException(new Error("Pending crash"), { boundary: "compact" });

    const enabled = await initWebSentry({
      dsn: "https://public@sentry.example.com/1",
      environment: "staging",
      release: "v1.2.3",
      tracesSampleRate: 0,
    });

    expect(enabled).toBe(true);
    const initArgs = mockBrowserSentry.init.mock.calls[0][0] as {
      integrations: (list: Array<{ name: string }>) => Array<{
        name: string;
        opts?: unknown;
      }>;
    };
    const resolvedIntegrations = initArgs.integrations([
      { name: "Breadcrumbs" },
      { name: "Dedupe" },
    ]);
    expect(mockBreadcrumbsIntegration).toHaveBeenCalledWith({ dom: false });
    expect(resolvedIntegrations[0]).toEqual({
      name: "Breadcrumbs",
      opts: { dom: false },
    });

    expect(mockBrowserSentry.setUser).toHaveBeenCalledWith({ id: "u-1" });
    expect(mockBrowserSentry.setTag).toHaveBeenCalledWith(
      "organization_id",
      "org-1",
    );
    expect(mockBrowserSentry.captureException).toHaveBeenCalledTimes(1);

    const err = new Error("Boundary crash");
    captureWebException(err, { boundary: "default", digest: "dig-9" });
    expect(mockBrowserSentry.captureException).toHaveBeenCalledWith(err);

    setWebSentryUser(null);
    expect(mockBrowserSentry.setUser).toHaveBeenLastCalledWith(null);
  });

  it("reapplies runtime environment/release/sampleRate after fallback init with same DSN", async () => {
    await initWebSentry({
      dsn: "https://public@sentry.example.com/1",
      environment: "development",
      release: undefined,
      tracesSampleRate: 0,
    });
    expect(mockBrowserSentry.init).toHaveBeenCalledTimes(1);

    await initWebSentry({
      dsn: "https://public@sentry.example.com/1",
      environment: "production",
      release: "v2.0.0",
      tracesSampleRate: 0.1,
    });
    expect(mockBrowserSentry.init).toHaveBeenCalledTimes(2);
    expect(mockBrowserSentry.init).toHaveBeenLastCalledWith(
      expect.objectContaining({
        environment: "production",
        release: "v2.0.0",
        tracesSampleRate: 0.1,
      }),
    );
  });

  it("bootstraps from /auth/public-config on fullscreen global-error failures", async () => {
    const fetchMock = vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        sentryDsn: "https://runtime@sentry.example.com/2",
        sentryEnvironment: "production",
        sentryRelease: "v1.5.0",
        sentryTracesSampleRate: 0,
      }),
    } as Response);

    const crash = new Error("Root layout crash");
    captureWebException(crash, { boundary: "fullscreen", digest: "root-500" });

    await new Promise((r) => setTimeout(r, 20));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/public-config",
      expect.objectContaining({ method: "GET", credentials: "omit" }),
    );
    expect(mockBrowserSentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: "https://runtime@sentry.example.com/2",
        release: "v1.5.0",
      }),
    );
    expect(mockBrowserSentry.captureException).toHaveBeenCalledWith(crash);
  });

  it("suppresses captures on an initialized client when explicitly disabled and re-enables on re-init", async () => {
    await initWebSentry({
      dsn: "https://public@sentry.example.com/1",
      environment: "production",
    });
    markWebSentryDisabled();

    captureWebException(new Error("suppressed while disabled"));
    expect(mockBrowserSentry.captureException).not.toHaveBeenCalled();

    await initWebSentry({
      dsn: "https://public@sentry.example.com/1",
      environment: "production",
    });
    const activeErr = new Error("sent after re-enable");
    captureWebException(activeErr);
    expect(mockBrowserSentry.captureException).toHaveBeenCalledWith(activeErr);
  });
});
