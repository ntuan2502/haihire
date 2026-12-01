import type { ServerResponse } from "node:http";

export type HttpsRedirectRequest = {
  secure?: boolean;
  headers: Record<string, string | string[] | undefined>;
  url?: string;
  socket?: { remoteAddress?: string };
};

export interface HttpsRedirectOptions {
  allowedOrigins: string[];
  allowedHosts: Set<string>;
  defaultCanonicalHost: string;
  forceRedirect?: boolean;
}

/**
 * Determines whether non-HTTPS requests should receive a 301 HTTPS redirect.
 * Explicit `FORCE_HTTPS_REDIRECT` (`true`/`false`) overrides origin inference;
 * otherwise redirects enable only when at least one `FRONTEND_URL` uses `https:`.
 */
export function resolveHttpsRedirectEnabled(
  allowedOrigins: string[],
  forceRedirect?: boolean,
): boolean {
  if (typeof forceRedirect === "boolean") {
    return forceRedirect;
  }
  return allowedOrigins.some((origin) => {
    try {
      return new URL(origin).protocol === "https:";
    } catch {
      return false;
    }
  });
}

function getHeaderFirstValue(
  header: string | string[] | undefined,
): string | undefined {
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw) return undefined;
  return raw.split(",")[0]?.trim();
}

function isProbeRequest(url: string): boolean {
  const pathOnly = url.split("?")[0] || "/";
  return (
    pathOnly === "/metrics" ||
    pathOnly === "/health" ||
    pathOnly.startsWith("/health/") ||
    pathOnly === "/api/health" ||
    pathOnly.startsWith("/api/health/")
  );
}

function isLoopbackIp(normalizedIp: string): boolean {
  return normalizedIp === "127.0.0.1" || normalizedIp === "::1";
}

function isPrivateNetworkIp(normalizedIp: string): boolean {
  return (
    normalizedIp.startsWith("10.") ||
    normalizedIp.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(normalizedIp) ||
    normalizedIp.startsWith("fc") ||
    normalizedIp.startsWith("fd") ||
    normalizedIp.startsWith("fe80:")
  );
}

/**
 * Builds middleware that attaches HSTS on HTTPS requests and enforces 301
 * HTTPS redirects when `FORCE_HTTPS_REDIRECT` or an `https://` origin enables it.
 */
export function createHttpsRedirectMiddleware(options: HttpsRedirectOptions) {
  const redirectEnabled = resolveHttpsRedirectEnabled(
    options.allowedOrigins,
    options.forceRedirect,
  );

  return (
    req: HttpsRedirectRequest,
    res: ServerResponse,
    next: () => void,
  ): void => {
    const rawUrl = req.url || "/";
    const url = `/${rawUrl.replace(/^\/+/, "")}`;
    const forwardedProto = getHeaderFirstValue(
      req.headers["x-forwarded-proto"],
    )?.toLowerCase();
    const isHttps = Boolean(req.secure) || forwardedProto === "https";

    if (isHttps) {
      res.setHeader(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains",
      );
    }

    if (!redirectEnabled || isProbeRequest(url) || isHttps) {
      next();
      return;
    }

    const remoteIp = req.socket?.remoteAddress || "";
    const normalizedIp = remoteIp.startsWith("::ffff:")
      ? remoteIp.slice(7)
      : remoteIp;

    if (
      isLoopbackIp(normalizedIp) ||
      (isPrivateNetworkIp(normalizedIp) && forwardedProto !== "http")
    ) {
      next();
      return;
    }

    const rawHost = getHeaderFirstValue(req.headers.host) || "";
    const safeHost = options.allowedHosts.has(rawHost.toLowerCase())
      ? rawHost
      : options.defaultCanonicalHost;
    res.writeHead(301, {
      Location: `https://${safeHost}${url}`,
    });
    res.end();
  };
}
