import { Injectable, Logger } from "@nestjs/common";
import type { OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { AsyncLocalStorage } from "node:async_hooks";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";
import { DEMO_ACCOUNTS } from "../auth/constants";
import { backendEnv } from "../config/env";
import { ensureDefaultDemoAccounts } from "./demo-seed.util";
import { createSerializedPgAdapter } from "./pg-serialized-adapter";

const connectionString = backendEnv.DATABASE_URL;

const PROXIED_PRISMA_DELEGATES = new Set<string>([
  "organization",
  "user",
  "organizationMember",
  "organizationRolePermission",
  "inviteLink",
  "inviteLinkUsage",
  "job",
  "candidate",
  "application",
  "interview",
  "emailTemplate",
  "emailFlowConfig",
  "emailSetting",
  "emailLog",
  "activityLog",
  "candidateDocument",
  "trackingLink",
  "trackingClick",
  "organizationWebhookSetting",
  "organizationAiConnection",
  "organizationAiFeatureRoute",
  "organizationAiSetting",
  "applicationAiEvaluation",
  "organizationAuditLog",
  "platformAuditLog",
  "userSecurityLog",
  "userSession",
  "userActionToken",
  "applicationNote",
  "candidateNote",
  "pipelineStage",
  "storedFile",
  "outboxEvent",
  "notificationPreference",
  "notification",
  "$queryRaw",
  "$executeRaw",
  "$queryRawUnsafe",
  "$executeRawUnsafe",
]);

export interface TenantRlsContext {
  tenantOrgId?: string | null;
  bypassRls?: boolean;
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);
  private readonly pool: Pool;
  private readonly als = new AsyncLocalStorage<PrismaService>();
  private readonly tenantContextAls = new AsyncLocalStorage<TenantRlsContext>();
  private readonly txRlsStates = new WeakMap<object, TenantRlsContext>();
  private readonly afterCommitCallbacks = new WeakMap<
    object,
    Array<() => void>
  >();
  private readonly self: PrismaService;

  constructor() {
    const pool = new Pool({
      connectionString,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      statement_timeout: 30000,
      idle_in_transaction_session_timeout: 60000,
    });
    const adapter = createSerializedPgAdapter(pool);
    super({ adapter });
    this.pool = pool;
    pool.on("error", (err: Error) => {
      this.logger.error(
        `Unexpected idle PostgreSQL pool error: ${err.message}`,
        err.stack,
      );
    });
    const proxied = new Proxy(this, {
      get: (target, prop, receiver) => {
        if (typeof prop === "string" && PROXIED_PRISMA_DELEGATES.has(prop)) {
          const txClient = target.als.getStore();
          if (txClient && txClient !== target && prop in txClient) {
            const val = Reflect.get(txClient, prop, txClient);
            return typeof val === "function" ? val.bind(txClient) : val;
          }
          const tenantCtx = target.tenantContextAls.getStore();
          if (tenantCtx && !txClient) {
            const baseVal = Reflect.get(target, prop, target);
            if (typeof baseVal === "function") {
              return (...args: unknown[]) =>
                target.self.runWithActiveTenantRls(tenantCtx, (rlsTx) => {
                  const txFn = Reflect.get(rlsTx, prop, rlsTx) as (
                    ...a: unknown[]
                  ) => Promise<unknown>;
                  return txFn.apply(rlsTx, args);
                });
            }
            if (baseVal && typeof baseVal === "object") {
              return new Proxy(baseVal as object, {
                get: (delegateTarget, methodProp, delegateReceiver) => {
                  const delegateVal = Reflect.get(
                    delegateTarget,
                    methodProp,
                    delegateReceiver,
                  );
                  if (typeof delegateVal !== "function") return delegateVal;
                  return (...args: unknown[]) =>
                    target.self.runWithActiveTenantRls(tenantCtx, (rlsTx) => {
                      const txDelegate = Reflect.get(
                        rlsTx,
                        prop,
                        rlsTx,
                      ) as object;
                      const txMethod = Reflect.get(
                        txDelegate,
                        methodProp,
                        txDelegate,
                      ) as (...a: unknown[]) => Promise<unknown>;
                      return txMethod.apply(txDelegate, args);
                    });
                },
              });
            }
          }
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    this.self = proxied;
    return proxied;
  }

  private async applyTransactionRlsContext(
    txClient: PrismaService,
    ctx: { tenantOrgId: string | null; bypassRls: boolean },
    requireRawExecutor: boolean,
  ): Promise<void> {
    const execRaw = (txClient as { $executeRaw?: unknown }).$executeRaw;
    const execRawUnsafe = (txClient as { $executeRawUnsafe?: unknown })
      .$executeRawUnsafe;
    if (
      requireRawExecutor &&
      (typeof execRaw !== "function" || typeof execRawUnsafe !== "function")
    ) {
      throw new Error(
        "Cannot enforce PostgreSQL RLS: raw SQL execution unavailable on transaction client.",
      );
    }
    const orgVal = ctx.tenantOrgId ?? "";
    const bypassVal = ctx.bypassRls ? "on" : "off";
    if (typeof execRaw === "function") {
      await txClient.$executeRaw`SELECT set_config('app.current_tenant_id', ${orgVal}, true), set_config('app.bypass_rls', ${bypassVal}, true)`;
    }
    if (typeof execRawUnsafe === "function") {
      await txClient.$executeRawUnsafe("SET LOCAL ROLE haihire_rls_user;");
      this.txRlsStates.set(txClient as unknown as object, {
        tenantOrgId: ctx.tenantOrgId,
        bypassRls: ctx.bypassRls,
      });
    }
  }

  private async runWithActiveTenantRls<T>(
    tenantCtx: TenantRlsContext,
    fn: (tx: PrismaService) => Promise<T>,
  ): Promise<T> {
    if (tenantCtx.bypassRls) {
      return this.withSystemRlsBypass(fn);
    }
    if (tenantCtx.tenantOrgId) {
      return this.withTenantRls(tenantCtx.tenantOrgId, fn);
    }
    return this.$transaction(async (txClient) => {
      await this.applyTransactionRlsContext(
        txClient as PrismaService,
        { tenantOrgId: null, bypassRls: false },
        true,
      );
      return this.tenantContextAls.run(
        { tenantOrgId: null, bypassRls: false },
        () =>
          this.als.run(txClient as PrismaService, () =>
            fn(txClient as PrismaService),
          ),
      );
    }) as Promise<T>;
  }

  /**
   * Alias for current transactional context or the base PrismaService instance.
   */
  get tx(): PrismaService {
    return this.als.getStore() ?? this.self;
  }

  /**
   * Binds tenant RLS metadata into AsyncLocalStorage for the duration of `fn`.
   */
  runWithTenantContext<T>(
    tenantOrgId: string | null | undefined,
    fn: () => T,
    options?: { bypassRls?: boolean },
  ): T {
    return this.tenantContextAls.run(
      {
        tenantOrgId: tenantOrgId ?? null,
        bypassRls: options?.bypassRls ?? false,
      },
      fn,
    );
  }

  /**
   * Returns the active AsyncLocalStorage tenant RLS context if present.
   */
  getCurrentTenantContext(): TenantRlsContext | undefined {
    return this.tenantContextAls.getStore();
  }

  /**
   * Runs a callback inside a PostgreSQL transaction with Row-Level Security enforced
   * under the non-superuser `haihire_rls_user` role for the given tenant.
   */
  async withTenantRls<T>(
    tenantOrgId: string,
    fn: (tx: PrismaService) => Promise<T>,
  ): Promise<T> {
    if (!tenantOrgId) {
      throw new Error("withTenantRls requires a non-empty tenantOrgId.");
    }
    const existing = this.als.getStore();
    if (existing) {
      const tenantCtx = this.tenantContextAls.getStore();
      const txState = this.txRlsStates.get(existing as unknown as object);
      if (tenantCtx?.bypassRls || txState?.bypassRls) {
        throw new Error(
          "Cannot enter tenant RLS context inside an active system RLS bypass transaction.",
        );
      }
      const activeOrgId = txState?.tenantOrgId ?? tenantCtx?.tenantOrgId;
      if (activeOrgId && activeOrgId !== tenantOrgId) {
        throw new Error(
          "Cannot switch tenant RLS context inside an active tenant transaction.",
        );
      }
      if (!activeOrgId) {
        await this.applyTransactionRlsContext(
          existing,
          { tenantOrgId, bypassRls: false },
          true,
        );
        let result!: T;
        try {
          result = await this.tenantContextAls.run(
            { tenantOrgId, bypassRls: false },
            () => fn(existing),
          );
        } catch (err) {
          try {
            await this.applyTransactionRlsContext(
              existing,
              { tenantOrgId: null, bypassRls: false },
              true,
            );
          } catch {
            // Preserve the callback's original error if the SQL transaction is already aborted.
          }
          throw err;
        }
        await this.applyTransactionRlsContext(
          existing,
          { tenantOrgId: null, bypassRls: false },
          true,
        );
        return result;
      }
      return fn(existing);
    }
    return this.$transaction(async (txClient) => {
      await this.applyTransactionRlsContext(
        txClient as PrismaService,
        { tenantOrgId, bypassRls: false },
        true,
      );
      return this.tenantContextAls.run({ tenantOrgId, bypassRls: false }, () =>
        this.als.run(txClient as PrismaService, () =>
          fn(txClient as PrismaService),
        ),
      );
    }) as Promise<T>;
  }

  /**
   * Runs a system/background callback inside a PostgreSQL transaction under
   * `haihire_rls_user` with explicit transaction-local `app.bypass_rls = 'on'`.
   */
  async withSystemRlsBypass<T>(
    fn: (tx: PrismaService) => Promise<T>,
  ): Promise<T> {
    const existing = this.als.getStore();
    if (existing) {
      const tenantCtx = this.tenantContextAls.getStore();
      const txState = this.txRlsStates.get(existing as unknown as object);
      if (!tenantCtx?.bypassRls && !txState?.bypassRls) {
        throw new Error(
          "Cannot enable system RLS bypass inside an active tenant-restricted transaction.",
        );
      }
      return fn(existing);
    }
    return this.$transaction(async (txClient) => {
      await this.applyTransactionRlsContext(
        txClient as PrismaService,
        { tenantOrgId: null, bypassRls: true },
        true,
      );
      return this.tenantContextAls.run(
        { tenantOrgId: null, bypassRls: true },
        () =>
          this.als.run(txClient as PrismaService, () =>
            fn(txClient as PrismaService),
          ),
      );
    }) as Promise<T>;
  }

  /**
   * Registers a side-effect callback to run only after the owning transaction commits.
   * Returns `false` when called outside a transaction so callers can run immediately.
   */
  registerAfterCommit(callback: () => void, tx?: PrismaService): boolean {
    const activeTx = (tx && tx !== this ? tx : this.als.getStore()) ?? null;
    if (!activeTx || activeTx === this) {
      return false;
    }
    const existing = this.afterCommitCallbacks.get(activeTx);
    if (existing) {
      existing.push(callback);
    } else {
      this.afterCommitCallbacks.set(activeTx, [callback]);
    }
    return true;
  }

  private flushAfterCommit(txClient: object | null): void {
    if (!txClient) return;
    const callbacks = this.afterCommitCallbacks.get(txClient);
    if (!callbacks || callbacks.length === 0) return;
    this.afterCommitCallbacks.delete(txClient);
    for (const cb of callbacks) {
      try {
        cb();
      } catch (err) {
        this.logger.warn(
          `After-commit callback failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  /**
   * Executes a callback within a database transaction, automatically propagating
   * AsyncLocalStorage context so nested transactional calls reuse the same transaction.
   */
  async transaction<T>(fn: (tx: PrismaService) => Promise<T>): Promise<T> {
    const existing = this.als.getStore();
    if (existing) {
      return fn(existing);
    }
    const tenantCtx = this.tenantContextAls.getStore();
    let capturedTx: object | null = null;
    const result = (await this.$transaction(async (txClient) => {
      capturedTx = txClient as object;
      if (tenantCtx) {
        await this.applyTransactionRlsContext(
          txClient as PrismaService,
          {
            tenantOrgId: tenantCtx.tenantOrgId ?? null,
            bypassRls: Boolean(tenantCtx.bypassRls),
          },
          false,
        );
      }
      return this.als.run(txClient as PrismaService, () =>
        fn(txClient as PrismaService),
      );
    })) as T;
    this.flushAfterCommit(capturedTx);
    return result;
  }

  async executeTx<T>(fn: (tx: PrismaService) => Promise<T>): Promise<T> {
    return this.transaction(fn);
  }

  async onModuleInit() {
    try {
      await this.$connect();

      try {
        await this.$executeRawUnsafe(
          "CREATE EXTENSION IF NOT EXISTS unaccent;",
        );
      } catch {
        // Non-superuser or non-Postgres environments may ignore extension creation; search falls back in JS.
      }

      if (
        backendEnv.SEED_DEMO_ON_BOOT &&
        backendEnv.NODE_ENV !== "production"
      ) {
        const existingUser = await this.user.findFirst({
          select: { id: true },
        });
        if (!existingUser) {
          await ensureDefaultDemoAccounts(this);
          this.logger.log(
            `Initialized default demo account: ${DEMO_ACCOUNTS.ADMIN.email} (ADMIN - demo-1)`,
          );
        }
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Database connection pending or initializing: ${msg}`);
    }
  }

  /**
   * Returns current connection pool statistics from pg.Pool.
   */
  getPoolStats() {
    return {
      totalCount: this.pool?.totalCount ?? 0,
      idleCount: this.pool?.idleCount ?? 0,
      waitingCount: this.pool?.waitingCount ?? 0,
      activeCount: Math.max(
        0,
        (this.pool?.totalCount ?? 0) - (this.pool?.idleCount ?? 0),
      ),
    };
  }

  async onModuleDestroy() {
    await this.$disconnect();
    await this.pool?.end();
  }
}

/**
 * Executes a callback within a database transaction, reusing an existing ALS context
 * or falling back gracefully to mock / plain DB runners across unit tests and production.
 */
export async function runInTransaction<T>(
  prisma: PrismaService,
  fn: (tx: PrismaService) => Promise<T>,
): Promise<T> {
  const p = prisma as unknown as {
    transaction?: (fn: (tx: PrismaService) => Promise<T>) => Promise<T>;
    executeTx?: (fn: (tx: PrismaService) => Promise<T>) => Promise<T>;
    $transaction?: (fn: (tx: PrismaService) => Promise<T>) => Promise<T>;
  };
  if (typeof p.transaction === "function") {
    return p.transaction(fn);
  }
  if (typeof p.executeTx === "function") {
    return p.executeTx(fn);
  }
  if (typeof p.$transaction === "function") {
    return p.$transaction(fn);
  }
  return fn(prisma);
}

/**
 * Executes a callback inside a tenant-scoped PostgreSQL RLS transaction when supported,
 * falling back gracefully to plain execution in lightweight unit-test mocks.
 */
export async function runWithTenantRls<T>(
  prisma: PrismaService,
  tenantOrgId: string,
  fn: (tx: PrismaService) => Promise<T>,
): Promise<T> {
  const p = prisma as unknown as {
    withTenantRls?: (
      orgId: string,
      fn: (tx: PrismaService) => Promise<T>,
    ) => Promise<T>;
  };
  if (typeof p.withTenantRls === "function") {
    return p.withTenantRls(tenantOrgId, fn);
  }
  return fn(prisma);
}

/**
 * Executes a callback inside a system RLS-bypass PostgreSQL transaction when supported,
 * falling back gracefully to `runInTransaction` / plain execution in unit-test mocks.
 */
export async function runWithSystemRlsBypass<T>(
  prisma: PrismaService,
  fn: (tx: PrismaService) => Promise<T>,
): Promise<T> {
  const p = prisma as unknown as {
    withSystemRlsBypass?: (fn: (tx: PrismaService) => Promise<T>) => Promise<T>;
  };
  if (typeof p.withSystemRlsBypass === "function") {
    return p.withSystemRlsBypass(fn);
  }
  return fn(prisma);
}
