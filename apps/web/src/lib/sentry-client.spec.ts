import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetWebSentryForTests,
  captureWebException,
  initWebSentry,
  setWebSentryUser,
} from "./sentry-client";

const mockBrowserSentry = {
  init: vi.fn(),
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
  });

  afterEach(() => {
    __resetWebSentryForTests();
    delete process.env.NEXT_PUBLIC_SENTRY_DSN;
  });

  it("no-ops when DSN is empty or unset", async () => {
    const enabled = await initWebSentry({ dsn: null });
    expect(enabled).toBe(false);
    expect(mockBrowserSentry.init).not.toHaveBeenCalled();

    captureWebException(new Error("ignored"));
    expect(mockBrowserSentry.captureException).not.toHaveBeenCalled();
  });

  it("initializes lazily with zero-PII settings and syncs only opaque user/org IDs", async () => {
    setWebSentryUser({ id: "u-1", organizationId: "org-1" });

    const enabled = await initWebSentry({
      dsn: "https://public@sentry.example.com/1",
      environment: "staging",
      release: "v1.2.3",
      tracesSampleRate: 0,
    });

    expect(enabled).toBe(true);
    expect(mockBrowserSentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: "https://public@sentry.example.com/1",
        environment: "staging",
        release: "v1.2.3",
        dataCollection: expect.objectContaining({
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
        }),
        tracesSampleRate: 0,
      }),
    );
    expect(mockBrowserSentry.setUser).toHaveBeenCalledWith({ id: "u-1" });
    expect(mockBrowserSentry.setTag).toHaveBeenCalledWith(
      "organization_id",
      "org-1",
    );

    const err = new Error("Boundary crash");
    captureWebException(err, { boundary: "fullscreen", digest: "dig-9" });
    expect(mockBrowserSentry.captureException).toHaveBeenCalledWith(err);

    setWebSentryUser(null);
    expect(mockBrowserSentry.setUser).toHaveBeenLastCalledWith(null);
  });
});
