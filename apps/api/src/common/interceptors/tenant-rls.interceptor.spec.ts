import type { CallHandler, ExecutionContext } from "@nestjs/common";
import { of, lastValueFrom } from "rxjs";
import { describe, expect, it, vi } from "vitest";
import { TenantRlsInterceptor } from "./tenant-rls.interceptor";
import type { PrismaService } from "../../prisma/prisma.service";

describe("TenantRlsInterceptor", () => {
  it("binds user.organizationId into PrismaService.runWithTenantContext for HTTP requests", async () => {
    const runWithTenantContext = vi.fn(
      (_orgId: string | null, fn: () => unknown) => fn(),
    );
    const prisma = { runWithTenantContext } as unknown as PrismaService;
    const interceptor = new TenantRlsInterceptor(prisma);

    const ctx = {
      getType: () => "http",
      switchToHttp: () => ({
        getRequest: () => ({ user: { organizationId: "org-123" } }),
      }),
    } as unknown as ExecutionContext;
    const next: CallHandler = {
      handle: () => of({ ok: true }),
    };

    const result = await lastValueFrom(interceptor.intercept(ctx, next));
    expect(result).toEqual({ ok: true });
    expect(runWithTenantContext).toHaveBeenCalledWith(
      "org-123",
      expect.any(Function),
    );
  });

  it("passes null tenantOrgId when request has no active organization", async () => {
    const runWithTenantContext = vi.fn(
      (_orgId: string | null, fn: () => unknown) => fn(),
    );
    const interceptor = new TenantRlsInterceptor({
      runWithTenantContext,
    } as unknown as PrismaService);

    const ctx = {
      getType: () => "http",
      switchToHttp: () => ({
        getRequest: () => ({ user: undefined }),
      }),
    } as unknown as ExecutionContext;
    const next: CallHandler = { handle: () => of("anon") };

    const result = await lastValueFrom(interceptor.intercept(ctx, next));
    expect(result).toBe("anon");
    expect(runWithTenantContext).toHaveBeenCalledWith(
      null,
      expect.any(Function),
    );
  });

  it("passes non-HTTP execution contexts through directly without entering tenant ALS", async () => {
    const runWithTenantContext = vi.fn();
    const interceptor = new TenantRlsInterceptor({
      runWithTenantContext,
    } as unknown as PrismaService);

    const ctx = {
      getType: () => "rpc",
    } as unknown as ExecutionContext;
    const next: CallHandler = { handle: () => of("rpc-ok") };

    const result = await lastValueFrom(interceptor.intercept(ctx, next));
    expect(result).toBe("rpc-ok");
    expect(runWithTenantContext).not.toHaveBeenCalled();
  });
});
