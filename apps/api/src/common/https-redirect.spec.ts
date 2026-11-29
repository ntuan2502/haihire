import type { ServerResponse } from "node:http";
import { describe, expect, it, vi } from "vitest";
import {
  createHttpsRedirectMiddleware,
  resolveHttpsRedirectEnabled,
  type HttpsRedirectRequest,
} from "./https-redirect";

function createMockResponse() {
  const headers: Record<string, string> = {};
  const res = {
    setHeader: vi.fn((key: string, value: string) => {
      headers[key] = value;
    }),
    writeHead: vi.fn(),
    end: vi.fn(),
  } as unknown as ServerResponse & {
    setHeader: ReturnType<typeof vi.fn>;
    writeHead: ReturnType<typeof vi.fn>;
    end: ReturnType<typeof vi.fn>;
  };
  return { res, headers };
}

function makeReq(
  overrides: Partial<HttpsRedirectRequest> = {},
): HttpsRedirectRequest {
  return {
    headers: { host: "localhost:8081" },
    url: "/jobs/public",
    socket: { remoteAddress: "::ffff:172.18.0.5" },
    ...overrides,
  } as HttpsRedirectRequest;
}

describe("https-redirect middleware", () => {
  it("disables redirect when FRONTEND_URL only contains http:// origins (local Docker staging)", () => {
    expect(resolveHttpsRedirectEnabled(["http://localhost:8081"])).toBe(false);

    const middleware = createHttpsRedirectMiddleware({
      allowedOrigins: ["http://localhost:8081"],
      allowedHosts: new Set(["localhost:8081"]),
      defaultCanonicalHost: "localhost:8081",
    });
    const next = vi.fn();
    const { res } = createMockResponse();

    middleware(
      makeReq({
        headers: {
          host: "localhost:8081",
          "x-forwarded-proto": "http",
        },
      }),
      res,
      next,
    );

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.writeHead).not.toHaveBeenCalled();
  });

  it("enforces 301 redirect for HTTP traffic through private proxy when FRONTEND_URL uses https://", () => {
    expect(resolveHttpsRedirectEnabled(["https://ats.yourcompany.com"])).toBe(
      true,
    );

    const middleware = createHttpsRedirectMiddleware({
      allowedOrigins: ["https://ats.yourcompany.com"],
      allowedHosts: new Set(["ats.yourcompany.com"]),
      defaultCanonicalHost: "ats.yourcompany.com",
    });
    const next = vi.fn();
    const { res } = createMockResponse();

    middleware(
      makeReq({
        headers: {
          host: "ats.yourcompany.com",
          "x-forwarded-proto": "http",
        },
        url: "/jobs/public?page=1",
      }),
      res,
      next,
    );

    expect(next).not.toHaveBeenCalled();
    expect(res.writeHead).toHaveBeenCalledWith(301, {
      Location: "https://ats.yourcompany.com/jobs/public?page=1",
    });
    expect(res.end).toHaveBeenCalledTimes(1);
  });

  it("attaches HSTS and calls next() when X-Forwarded-Proto is https", () => {
    const middleware = createHttpsRedirectMiddleware({
      allowedOrigins: ["https://ats.yourcompany.com"],
      allowedHosts: new Set(["ats.yourcompany.com"]),
      defaultCanonicalHost: "ats.yourcompany.com",
    });
    const next = vi.fn();
    const { res, headers } = createMockResponse();

    middleware(
      makeReq({
        headers: {
          host: "ats.yourcompany.com",
          "x-forwarded-proto": "https, http",
        },
      }),
      res,
      next,
    );

    expect(next).toHaveBeenCalledTimes(1);
    expect(headers["Strict-Transport-Security"]).toBe(
      "max-age=31536000; includeSubDomains",
    );
    expect(res.writeHead).not.toHaveBeenCalled();
  });

  it("honors explicit FORCE_HTTPS_REDIRECT=true and FORCE_HTTPS_REDIRECT=false overrides", () => {
    expect(resolveHttpsRedirectEnabled(["http://localhost:8081"], true)).toBe(
      true,
    );
    expect(
      resolveHttpsRedirectEnabled(["https://ats.yourcompany.com"], false),
    ).toBe(false);

    const forceOffMiddleware = createHttpsRedirectMiddleware({
      allowedOrigins: ["https://ats.yourcompany.com"],
      allowedHosts: new Set(["ats.yourcompany.com"]),
      defaultCanonicalHost: "ats.yourcompany.com",
      forceRedirect: false,
    });
    const next = vi.fn();
    const { res } = createMockResponse();

    forceOffMiddleware(
      makeReq({
        headers: {
          host: "ats.yourcompany.com",
          "x-forwarded-proto": "http",
        },
      }),
      res,
      next,
    );
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.writeHead).not.toHaveBeenCalled();
  });

  it("bypasses health/metrics probes and falls back to defaultCanonicalHost for untrusted hosts", () => {
    const middleware = createHttpsRedirectMiddleware({
      allowedOrigins: ["https://ats.yourcompany.com"],
      allowedHosts: new Set(["ats.yourcompany.com"]),
      defaultCanonicalHost: "ats.yourcompany.com",
    });

    const probeNext = vi.fn();
    const probeRes = createMockResponse();
    middleware(
      makeReq({
        url: "/health",
        headers: { host: "evil.example.com", "x-forwarded-proto": "http" },
        socket: { remoteAddress: "203.0.113.10" },
      }),
      probeRes.res,
      probeNext,
    );
    expect(probeNext).toHaveBeenCalledTimes(1);

    const untrustedNext = vi.fn();
    const untrustedRes = createMockResponse();
    middleware(
      makeReq({
        url: "/candidates",
        headers: { host: "evil.example.com", "x-forwarded-proto": "http" },
        socket: { remoteAddress: "203.0.113.10" },
      }),
      untrustedRes.res,
      untrustedNext,
    );
    expect(untrustedNext).not.toHaveBeenCalled();
    expect(untrustedRes.res.writeHead).toHaveBeenCalledWith(301, {
      Location: "https://ats.yourcompany.com/candidates",
    });
  });
});
