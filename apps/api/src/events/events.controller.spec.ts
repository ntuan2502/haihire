import type { Request } from "express";
import { of, lastValueFrom } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventsController } from "./events.controller";
import type { EventsService } from "./events.service";

describe("EventsController", () => {
  const mockEventsService = {
    subscribeWithToken: vi.fn(),
  };

  let controller: EventsController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new EventsController(
      mockEventsService as unknown as EventsService,
    );
  });

  it("prefers haihire_token cookie when subscribing to SSE", async () => {
    mockEventsService.subscribeWithToken.mockReturnValue(
      of({ data: { type: "CONNECTED" } }),
    );

    const req = {
      cookies: { haihire_token: "cookie-jwt" },
      headers: { authorization: "Bearer header-jwt" },
    } as unknown as Request;

    const event = await lastValueFrom(controller.sse(req));
    expect(mockEventsService.subscribeWithToken).toHaveBeenCalledWith(
      "cookie-jwt",
    );
    expect(event).toEqual({ data: { type: "CONNECTED" } });
  });

  it("falls back to Bearer Authorization header when cookie is absent", () => {
    mockEventsService.subscribeWithToken.mockReturnValue(of({ data: "ok" }));

    const req = {
      cookies: {},
      headers: { authorization: "Bearer header-jwt-token" },
    } as unknown as Request;

    controller.sse(req);
    expect(mockEventsService.subscribeWithToken).toHaveBeenCalledWith(
      "header-jwt-token",
    );
  });

  it("passes undefined token when neither cookie nor Bearer header is present", () => {
    mockEventsService.subscribeWithToken.mockReturnValue(of({ data: "err" }));

    controller.sse({ headers: {} } as unknown as Request);
    expect(mockEventsService.subscribeWithToken).toHaveBeenCalledWith(
      undefined,
    );
  });
});
