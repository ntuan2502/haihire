import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ExceptionFilter,
  type ArgumentsHost,
} from "@nestjs/common";
import { APP_ERROR_CODES } from "@haihire/shared";
import type { Response } from "express";
import { correlationStorage } from "./middleware/correlation-id.middleware";
import { sanitizeLogPath } from "./logger/sanitize-log-path";
import { captureApiException } from "./sentry/sentry";

function isNestValidationPayload(body: Record<string, unknown>): boolean {
  return (
    Array.isArray(body.message) ||
    (typeof body.message === "string" &&
      body.message.startsWith("Validation failed"))
  );
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request =
      typeof ctx.getRequest === "function"
        ? ctx.getRequest<{
            method?: string;
            originalUrl?: string;
            url?: string;
            baseUrl?: string;
            route?: { path?: string };
            headers?: Record<string, string | string[] | undefined>;
            user?: { id?: string; organizationId?: string };
          }>()
        : undefined;

    const getSentryContext = (statusCode: number) => {
      const headerReqId = request?.headers?.["x-request-id"];
      const requestId =
        correlationStorage.getStore()?.requestId ||
        (Array.isArray(headerReqId) ? headerReqId[0] : headerReqId) ||
        undefined;
      const route =
        request?.route && typeof request.route.path === "string"
          ? `${request.baseUrl || ""}${request.route.path}`
          : sanitizeLogPath(
              (request?.originalUrl || request?.url || "/").split("?")[0],
            );
      return {
        requestId,
        organizationId: request?.user?.organizationId,
        userId: request?.user?.id,
        method: request?.method,
        route,
        statusCode,
      };
    };

    // 1. Check for rate limit / throttler exception (including ESM/CJS hazard)
    const errObj = (
      exception && typeof exception === "object" ? exception : null
    ) as Record<string, unknown> | null;
    const hasStructuredAppCode =
      typeof errObj?.code === "string" && errObj.code.length > 0;
    const isThrottler =
      errObj?.name === "ThrottlerException" ||
      exception?.constructor?.name === "ThrottlerException" ||
      (errObj?.status === HttpStatus.TOO_MANY_REQUESTS &&
        !hasStructuredAppCode);

    if (isThrottler) {
      return response.status(HttpStatus.TOO_MANY_REQUESTS).json({
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        code: "TOO_MANY_REQUESTS",
        message: "Too many requests. Please slow down and try again later.",
      });
    }

    // 2. Check for standard HttpException or duck-typed HttpException
    const duckException = errObj as {
      getStatus?: () => number;
      getResponse?: () => unknown;
    } | null;
    if (
      exception instanceof HttpException ||
      (typeof duckException?.getStatus === "function" &&
        typeof duckException?.getResponse === "function")
    ) {
      const status = duckException?.getStatus
        ? duckException.getStatus()
        : (exception as HttpException).getStatus();
      const res = duckException?.getResponse
        ? duckException.getResponse()
        : (exception as HttpException).getResponse();
      const body =
        typeof res === "string" ? { statusCode: status, message: res } : res;
      if (
        status === HttpStatus.BAD_REQUEST &&
        body &&
        typeof body === "object" &&
        !("code" in body) &&
        isNestValidationPayload(body as Record<string, unknown>)
      ) {
        return response.status(status).json({
          ...(body as Record<string, unknown>),
          code: APP_ERROR_CODES.VALIDATION_ERROR,
        });
      }
      if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
        captureApiException(exception, getSentryContext(status));
      }
      return response.status(status).json(body);
    }

    // 3. Unhandled exceptions
    captureApiException(
      exception,
      getSentryContext(HttpStatus.INTERNAL_SERVER_ERROR),
    );
    this.logger.error(
      "Unhandled Exception in GlobalExceptionFilter",
      exception instanceof Error ? exception.stack : String(exception),
    );
    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: APP_ERROR_CODES.GENERIC_ERROR,
      message: "Internal server error",
    });
  }
}
