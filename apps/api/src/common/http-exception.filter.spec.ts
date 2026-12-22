import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  BadRequestException,
  HttpStatus,
  InternalServerErrorException,
  type ArgumentsHost,
} from "@nestjs/common";
import { AppException } from "./app-exception";
import { GlobalExceptionFilter } from "./http-exception.filter";
import * as sentryModule from "./sentry/sentry";

function createMockHost() {
  const jsonMock = vi.fn();
  const statusMock = vi.fn().mockReturnValue({ json: jsonMock });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status: statusMock }),
    }),
  } as unknown as ArgumentsHost;

  return { host, statusMock, jsonMock };
}

describe("GlobalExceptionFilter", () => {
  const filter = new GlobalExceptionFilter();

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("injects VALIDATION_ERROR code on codeless array BadRequestException payloads", () => {
    const { host, statusMock, jsonMock } = createMockHost();
    const exception = new BadRequestException({
      statusCode: 400,
      error: "Bad Request",
      message: ["email must be an email"],
    });

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(jsonMock).toHaveBeenCalledWith({
      statusCode: 400,
      error: "Bad Request",
      message: ["email must be an email"],
      code: "VALIDATION_ERROR",
    });
  });

  it("injects VALIDATION_ERROR code on ParseUUIDPipe BadRequestException", () => {
    const { host, statusMock, jsonMock } = createMockHost();
    const exception = new BadRequestException(
      "Validation failed (uuid is expected)",
    );

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(jsonMock).toHaveBeenCalledWith({
      statusCode: 400,
      error: "Bad Request",
      message: "Validation failed (uuid is expected)",
      code: "VALIDATION_ERROR",
    });
  });

  it("preserves explicit error code when already present", () => {
    const { host, statusMock, jsonMock } = createMockHost();
    const exception = new BadRequestException({
      statusCode: 400,
      code: "ORG_NAME_REQUIRED",
      message: "Organization name is required",
    });

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(jsonMock).toHaveBeenCalledWith({
      statusCode: 400,
      code: "ORG_NAME_REQUIRED",
      message: "Organization name is required",
    });
  });

  it("preserves explicit structured code on 429 AppException responses", () => {
    const { host, statusMock, jsonMock } = createMockHost();
    const exception = new AppException(
      "ORG_INVITE_DAILY_LIMIT_REACHED",
      "Daily limit reached",
      HttpStatus.TOO_MANY_REQUESTS,
      { max: 30 },
    );

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
    expect(jsonMock).toHaveBeenCalledWith({
      statusCode: 429,
      code: "ORG_INVITE_DAILY_LIMIT_REACHED",
      message: "Daily limit reached",
      params: { max: 30 },
    });
  });

  it("reports unhandled and 5xx exceptions to Sentry while skipping 4xx responses", () => {
    const captureSpy = vi
      .spyOn(sentryModule, "captureApiException")
      .mockImplementation(() => {});

    // 4xx must NOT be reported
    const badHost = createMockHost();
    filter.catch(new BadRequestException("Bad input"), badHost.host);
    expect(captureSpy).not.toHaveBeenCalled();

    // 5xx HttpException MUST be reported with safe tags
    const reqJson = vi.fn();
    const reqStatus = vi.fn().mockReturnValue({ json: reqJson });
    const http500Host = {
      switchToHttp: () => ({
        getResponse: () => ({ status: reqStatus }),
        getRequest: () => ({
          method: "POST",
          originalUrl: "/applications/apply",
          headers: { "x-request-id": "req-500" },
          user: { id: "user-1", organizationId: "org-1" },
        }),
      }),
    } as unknown as ArgumentsHost;

    const err500 = new InternalServerErrorException("Downstream failure");
    filter.catch(err500, http500Host);
    expect(captureSpy).toHaveBeenCalledWith(
      err500,
      expect.objectContaining({
        requestId: "req-500",
        organizationId: "org-1",
        userId: "user-1",
        method: "POST",
        statusCode: 500,
      }),
    );

    // Unhandled exception MUST be reported
    const unknownErr = new Error("Unexpected crash");
    filter.catch(unknownErr, http500Host);
    expect(captureSpy).toHaveBeenCalledWith(
      unknownErr,
      expect.objectContaining({ statusCode: 500 }),
    );
  });
});
