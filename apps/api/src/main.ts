import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { env } from "./config/env";
import { GlobalExceptionFilter } from "./common/http-exception.filter";
import { MetricsService } from "./metrics/metrics.service";
import { CorrelationLogger } from "./common/logger/correlation-logger.service";
import { sanitizeLogPath } from "./common/logger/sanitize-log-path";
import { correlationStorage } from "./common/middleware/correlation-id.middleware";
import { createHttpsRedirectMiddleware } from "./common/https-redirect";
import {
  captureApiException,
  flushApiSentry,
  initApiSentry,
} from "./common/sentry/sentry";
import type { IncomingMessage, ServerResponse } from "node:http";

async function bootstrap() {
  initApiSentry();
  const app = await NestFactory.create(AppModule, {
    logger: new CorrelationLogger(),
  });
  app.enableShutdownHooks();

  const expressApp = app.getHttpAdapter().getInstance() as {
    set?: (setting: string, val: unknown) => void;
  };
  if (typeof expressApp?.set === "function") {
    expressApp.set("trust proxy", 1);
  }

  const metricsService = app.get(MetricsService, { strict: false });

  // Strict CORS whitelist from FRONTEND_URL
  const allowedOrigins = env.FRONTEND_URL.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const allowedHosts = new Set(
    allowedOrigins
      .map((origin) => {
        try {
          return new URL(origin).host.toLowerCase();
        } catch {
          return null;
        }
      })
      .filter((h): h is string => Boolean(h)),
  );
  const defaultCanonicalHost = Array.from(allowedHosts)[0] || "localhost";

  app.enableCors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : false,
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
    credentials: true,
  });

  // Standard HTTP security headers
  app.use(
    (
      _req: unknown,
      res: { setHeader: (k: string, v: string) => void },
      next: () => void,
    ) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("X-XSS-Protection", "1; mode=block");
      res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
      res.setHeader(
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=()",
      );
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self';",
      );
      next();
    },
  );

  // Production HTTPS redirection (enforced only when FRONTEND_URL uses https:// or FORCE_HTTPS_REDIRECT is set)
  if (env.NODE_ENV === "production") {
    app.use(
      createHttpsRedirectMiddleware({
        allowedOrigins,
        allowedHosts,
        defaultCanonicalHost,
        forceRedirect: env.FORCE_HTTPS_REDIRECT,
      }),
    );
  }

  // Structured Logging & Prometheus Request Recording Middleware (Zero PII leak)
  app.use(
    (
      req: IncomingMessage & {
        originalUrl?: string;
        url?: string;
        baseUrl?: string;
        route?: { path?: string };
        user?: { id?: string; organizationId?: string };
      },
      res: ServerResponse,
      next: () => void,
    ) => {
      const start = Date.now();
      const rawUrl = req.originalUrl || req.url || "/";
      const cleanPath = rawUrl.split("?")[0];

      res.on("finish", () => {
        const durationMs = Date.now() - start;
        const status = res.statusCode;

        // 1. Resolve normalized route template for metrics (prevents high cardinality & token leak)
        let metricRoute = "NOT_FOUND";
        if (status === 404) {
          metricRoute = "NOT_FOUND";
        } else if (req.route && typeof req.route.path === "string") {
          metricRoute = `${req.baseUrl || ""}${req.route.path}`;
        } else {
          metricRoute = sanitizeLogPath(cleanPath);
        }

        // 1. Record Prometheus metrics
        if (metricsService) {
          metricsService.recordRequest(metricRoute, status, durationMs);
        }

        // 2. Structured JSON logging (skip polling noise on /health and /metrics unless error)
        if (
          (cleanPath === "/health" || cleanPath === "/metrics") &&
          status < 400
        ) {
          return;
        }

        const logPayload = {
          level: status >= 500 ? "error" : status >= 400 ? "warn" : "info",
          timestamp: new Date().toISOString(),
          type: "HTTP_ACCESS",
          requestId:
            correlationStorage.getStore()?.requestId ||
            (res.getHeader("X-Request-ID") as string) ||
            "-",
          method: req.method,
          path: sanitizeLogPath(cleanPath),
          status,
          latencyMs: durationMs,
          userId: req.user?.id || "-",
          orgId: req.user?.organizationId || "-",
        };
        console.log(JSON.stringify(logPayload));
      });

      next();
    },
  );

  // Lightweight cookie parser middleware with safe decodeURIComponent guard
  app.use(
    (
      req: { headers?: { cookie?: string }; cookies?: Record<string, string> },
      _res: unknown,
      next: () => void,
    ) => {
      if (req.headers?.cookie && !req.cookies) {
        const parsed: Record<string, string> = {};
        const pairs = req.headers.cookie.split(";");
        for (const pair of pairs) {
          const idx = pair.indexOf("=");
          if (idx > 0) {
            try {
              const key = decodeURIComponent(pair.slice(0, idx).trim());
              const val = decodeURIComponent(pair.slice(idx + 1).trim());
              parsed[key] = val;
            } catch {
              // Malformed URL encoding in cookie string, ignore malformed pair safely
            }
          }
        }
        req.cookies = parsed;
      } else if (!req.cookies) {
        req.cookies = {};
      }
      next();
    },
  );

  // Global exception filter handling Rate Limiting (429) and standard HTTP errors
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Graceful shutdown on SIGTERM / SIGINT with 30s timeout guard
  let isShuttingDown = false;
  const gracefulShutdown = async (signal: string) => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;
    console.log(
      `[Lifecycle] Received ${signal}. Starting 30s graceful shutdown drain...`,
    );
    const forceExitTimer = setTimeout(() => {
      console.error(
        "[Lifecycle] Graceful shutdown timeout (30s) exceeded. Forcing process exit.",
      );
      process.exit(1);
    }, 30000);
    forceExitTimer.unref?.();

    try {
      await app.close();
      await flushApiSentry(2000);
      clearTimeout(forceExitTimer);
      console.log("[Lifecycle] HaiHire backend shutdown completed cleanly.");
      process.exit(0);
    } catch (err: unknown) {
      captureApiException(err, { tags: { lifecycle: "shutdown" } });
      await flushApiSentry(2000);
      clearTimeout(forceExitTimer);
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[Lifecycle] Error during shutdown:", msg);
      process.exit(1);
    }
  };

  let isExitingFatal = false;
  const handleFatalError = (
    lifecycle: "unhandledRejection" | "uncaughtException",
    error: unknown,
  ) => {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`[Lifecycle] ${lifecycle}:`, msg);
    captureApiException(error, { tags: { lifecycle } });
    if (isExitingFatal) {
      return;
    }
    isExitingFatal = true;
    void flushApiSentry(2000).finally(() => process.exit(1));
  };

  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));
  process.on("unhandledRejection", (reason: unknown) => {
    handleFatalError("unhandledRejection", reason);
  });
  process.on("uncaughtException", (err: Error) => {
    handleFatalError("uncaughtException", err);
  });

  await app.listen(env.PORT, "0.0.0.0");
  console.log(`HaiHire Backend running at http://0.0.0.0:${env.PORT}`);
}

bootstrap().catch(async (error) => {
  console.error("Failed to start server", error);
  captureApiException(error, { tags: { lifecycle: "bootstrap" } });
  await flushApiSentry(2000);
  process.exit(1);
});
