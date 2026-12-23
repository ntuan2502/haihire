import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as Sentry from "@sentry/node";
import {
  __setApiSentryInitializedForTests,
  captureApiException,
  flushApiSentry,
} from "./sentry";

vi.mock("@sentry/node", () => ({
  init: vi.fn(),
  withScope: vi.fn((cb: (scope: unknown) => void) => {
    const scope = {
      setTag: vi.fn(),
      setUser: vi.fn(),
      setExtra: vi.fn(),
    };
    cb(scope);
  }),
  captureException: vi.fn(),
  flush: vi.fn().mockResolvedValue(true),
}));

describe("API Sentry wrapper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __setApiSentryInitializedForTests(false);
  });

  afterEach(() => {
    __setApiSentryInitializedForTests(false);
  });

  it("no-ops capture and flush when not initialized", async () => {
    captureApiException(new Error("boom"), { requestId: "req-1" });
    await flushApiSentry(500);

    expect(Sentry.withScope).not.toHaveBeenCalled();
    expect(Sentry.captureException).not.toHaveBeenCalled();
    expect(Sentry.flush).not.toHaveBeenCalled();
  });

  it("attaches opaque tags and user ID only when initialized", async () => {
    __setApiSentryInitializedForTests(true);
    const scopeMock = {
      setTag: vi.fn(),
      setUser: vi.fn(),
      setExtra: vi.fn(),
    };
    vi.mocked(Sentry.withScope).mockImplementationOnce(((
      cb: (scope: Sentry.Scope) => void,
    ) => {
      cb(scopeMock as unknown as Sentry.Scope);
      return undefined;
    }) as typeof Sentry.withScope);

    const err = new Error("DB failure");
    captureApiException(err, {
      requestId: "req-42",
      organizationId: "org-99",
      userId: "user-7",
      queue: "permanent-purge-dlq",
      jobName: "scheduled-purge",
      statusCode: 500,
    });

    expect(scopeMock.setTag).toHaveBeenCalledWith("request_id", "req-42");
    expect(scopeMock.setTag).toHaveBeenCalledWith("organization_id", "org-99");
    expect(scopeMock.setTag).toHaveBeenCalledWith(
      "queue",
      "permanent-purge-dlq",
    );
    expect(scopeMock.setTag).toHaveBeenCalledWith(
      "job_name",
      "scheduled-purge",
    );
    expect(scopeMock.setTag).toHaveBeenCalledWith("http_status", "500");
    expect(scopeMock.setUser).toHaveBeenCalledWith({ id: "user-7" });
    expect(Sentry.captureException).toHaveBeenCalledWith(err);

    await flushApiSentry(1000);
    expect(Sentry.flush).toHaveBeenCalledWith(1000);
  });
});
