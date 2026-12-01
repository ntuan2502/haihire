import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { PrismaService, runInTransaction } from "./prisma.service";

describe("PrismaService transaction context", () => {
  let prisma: PrismaService;
  let transactions: PrismaService[];
  let baseClient: PrismaService;

  beforeEach(() => {
    prisma = new PrismaService();
    baseClient = prisma.tx;
    transactions = [];
    // Stub the database boundary; transaction(), tx, and ALS remain the real implementation.
    vi.spyOn(prisma, "$transaction").mockImplementation((async (
      callback: (tx: PrismaService) => Promise<unknown>,
    ) => {
      const tx = { marker: Symbol("transaction") } as unknown as PrismaService;
      transactions.push(tx);
      return callback(tx);
    }) as unknown as PrismaService["$transaction"]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses the base client outside transactions", () => {
    expect(prisma.tx === baseClient).toBe(true);
    expect(typeof baseClient.transaction).toBe("function");
    expect(transactions).toHaveLength(0);
  });

  it("reuses one transaction across nested helpers and asynchronous continuations", async () => {
    const result = await runInTransaction(prisma, async (outer) => {
      expect(prisma.tx).toBe(outer);
      await Promise.resolve();
      return prisma.executeTx(async (inner) => {
        expect(inner).toBe(outer);
        expect(prisma.tx).toBe(outer);
        return "committed";
      });
    });
    expect(result).toBe("committed");
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.tx === baseClient).toBe(true);
  });

  it("keeps simultaneous asynchronous transactions isolated", async () => {
    let entered = 0;
    let release!: () => void;
    const bothEntered = new Promise<void>((resolve) => {
      release = resolve;
    });
    const branch = () =>
      prisma.transaction(async (tx) => {
        if (++entered === 2) release();
        await bothEntered;
        expect(prisma.tx).toBe(tx);
        await prisma.transaction(async (nested) => {
          expect(nested).toBe(tx);
        });
        return tx;
      });
    const [first, second] = await Promise.all([branch(), branch()]);
    expect(first).not.toBe(second);
    expect(transactions).toHaveLength(2);
    expect(prisma.tx === baseClient).toBe(true);
  });

  it("propagates failure and clears context before the next transaction", async () => {
    const failure = new Error("write failed");
    await expect(
      prisma.transaction(async () => {
        await prisma.transaction(async () => {
          throw failure;
        });
      }),
    ).rejects.toBe(failure);
    expect(prisma.tx === baseClient).toBe(true);
    await prisma.transaction(async (tx) => {
      expect(tx).not.toBe(transactions[0]);
      expect(prisma.tx).toBe(tx);
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(prisma.tx === baseClient).toBe(true);
  });

  it("disconnects prisma client and ends the pool on onModuleDestroy", async () => {
    const disconnectSpy = vi.spyOn(prisma, "$disconnect").mockResolvedValue();
    const endSpy = vi
      .spyOn(
        (prisma as unknown as { pool: { end: () => Promise<void> } }).pool,
        "end",
      )
      .mockResolvedValue();
    await prisma.onModuleDestroy();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(endSpy).toHaveBeenCalledTimes(1);
  });

  it("forwards model delegate access on PrismaService to the active ALS transaction client", async () => {
    const txJobFindMany = vi.fn().mockResolvedValue([{ id: "tx-job-1" }]);
    const txWithDelegate = {
      job: { findMany: txJobFindMany },
    } as unknown as PrismaService;

    vi.spyOn(prisma, "$transaction").mockImplementationOnce((async (
      callback: (tx: PrismaService) => Promise<unknown>,
    ) => callback(txWithDelegate)) as unknown as PrismaService["$transaction"]);

    const rows = await prisma.transaction(async () => {
      return prisma.job.findMany({ where: { organizationId: "org-1" } });
    });

    expect(txJobFindMany).toHaveBeenCalledTimes(1);
    expect(rows).toEqual([{ id: "tx-job-1" }]);
  });

  it("enforces fail-closed PostgreSQL RLS for standalone queries inside runWithTenantContext even when tenantOrgId is null (C-01)", async () => {
    const executedSql: string[] = [];
    const executeRawUnsafe = vi.fn(async (sql: string) => {
      executedSql.push(sql);
      return 0;
    });
    const executeRaw = vi.fn(
      async (strings: TemplateStringsArray, ...vals: unknown[]) => {
        executedSql.push(`${strings.join("?")} [${vals.join(",")}]`);
        return 0;
      },
    );
    const txCandidateFindMany = vi.fn().mockResolvedValue([]);
    const txClient = {
      $executeRaw: executeRaw,
      $executeRawUnsafe: executeRawUnsafe,
      candidate: { findMany: txCandidateFindMany },
    } as unknown as PrismaService;

    vi.spyOn(prisma, "$transaction").mockImplementation((async (
      callback: (tx: PrismaService) => Promise<unknown>,
    ) => callback(txClient)) as unknown as PrismaService["$transaction"]);

    // 1. Standalone query inside active tenant context executes inside RLS tx with tenant ID
    await prisma.runWithTenantContext("org-alpha", () =>
      prisma.candidate.findMany({ where: { organizationId: "org-alpha" } }),
    );
    expect(executeRaw).toHaveBeenLastCalledWith(
      expect.anything(),
      "org-alpha",
      "off",
    );
    expect(executeRawUnsafe).toHaveBeenCalledWith(
      "SET LOCAL ROLE haihire_rls_user;",
    );
    expect(txCandidateFindMany).toHaveBeenCalledTimes(1);

    // 2. Standalone query inside null-tenant context still enters fail-closed RLS tx
    executeRaw.mockClear();
    executeRawUnsafe.mockClear();
    await prisma.runWithTenantContext(null, () =>
      prisma.candidate.findMany({}),
    );
    expect(executeRaw).toHaveBeenLastCalledWith(expect.anything(), "", "off");
    expect(executeRawUnsafe).toHaveBeenCalledWith(
      "SET LOCAL ROLE haihire_rls_user;",
    );

    // 3. transaction() inside null-tenant context also applies fail-closed RLS
    executeRaw.mockClear();
    executeRawUnsafe.mockClear();
    await prisma.runWithTenantContext(null, () =>
      prisma.transaction(async (tx) => tx.candidate.findMany({})),
    );
    expect(executeRaw).toHaveBeenLastCalledWith(expect.anything(), "", "off");
    expect(executeRawUnsafe).toHaveBeenCalledWith(
      "SET LOCAL ROLE haihire_rls_user;",
    );
  });

  it("promotes non-RLS outer transactions on nested withTenantRls and fails closed if raw SQL executor is absent (C-01)", async () => {
    const executeRaw = vi.fn().mockResolvedValue(0);
    const executeRawUnsafe = vi.fn().mockResolvedValue(0);
    const txWithRaw = {
      $executeRaw: executeRaw,
      $executeRawUnsafe: executeRawUnsafe,
      candidate: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    const txSpy = vi.spyOn(prisma, "$transaction");
    txSpy.mockImplementationOnce((async (
      callback: (tx: PrismaService) => Promise<unknown>,
    ) => callback(txWithRaw)) as unknown as PrismaService["$transaction"]);

    await prisma.runWithTenantContext(null, () =>
      prisma.transaction(async () => {
        await prisma.withTenantRls("org-promoted", async (innerTx) => {
          expect(innerTx).toBe(txWithRaw);
          await innerTx.candidate.findMany({});
          // Switching tenant inside promoted transaction must throw
          await expect(
            prisma.withTenantRls("org-other", async () => "bad"),
          ).rejects.toThrow("Cannot switch tenant RLS context");
        });
      }),
    );

    // Promoted transaction set org-promoted + SET LOCAL ROLE, then reset GUC on exit
    expect(executeRaw).toHaveBeenCalledWith(
      expect.anything(),
      "org-promoted",
      "off",
    );
    expect(executeRaw).toHaveBeenLastCalledWith(expect.anything(), "", "off");
    expect(executeRawUnsafe).toHaveBeenCalledWith(
      "SET LOCAL ROLE haihire_rls_user;",
    );

    // Outer tx lacking $executeRawUnsafe must fail closed instead of ignoring RLS
    const txWithoutRaw = {
      candidate: { findMany: vi.fn() },
    } as unknown as PrismaService;
    txSpy.mockImplementationOnce((async (
      callback: (tx: PrismaService) => Promise<unknown>,
    ) => callback(txWithoutRaw)) as unknown as PrismaService["$transaction"]);

    await expect(
      prisma.transaction(async () =>
        prisma.withTenantRls("org-1", async () => "should-not-run"),
      ),
    ).rejects.toThrow("Cannot enforce PostgreSQL RLS");
  });

  it("restores null outer tenant scope when a nested withTenantRls callback throws a caught application error", async () => {
    const executeRaw = vi.fn().mockResolvedValue(0);
    const executeRawUnsafe = vi.fn().mockResolvedValue(0);
    const txWithRaw = {
      $executeRaw: executeRaw,
      $executeRawUnsafe: executeRawUnsafe,
    } as unknown as PrismaService;

    const txSpy = vi.spyOn(prisma, "$transaction");
    txSpy.mockImplementationOnce((async (
      callback: (tx: PrismaService) => Promise<unknown>,
    ) => callback(txWithRaw)) as unknown as PrismaService["$transaction"]);

    await prisma.runWithTenantContext(null, () =>
      prisma.transaction(async () => {
        await expect(
          prisma.withTenantRls("org-a", async () => {
            throw new Error("recoverable domain error");
          }),
        ).rejects.toThrow("recoverable domain error");

        // Outer null-tenant scope must be restored so switching to org-b succeeds
        await prisma.withTenantRls("org-b", async (innerTx) => {
          expect(innerTx).toBe(txWithRaw);
        });
      }),
    );

    expect(executeRaw).toHaveBeenCalledWith(expect.anything(), "org-a", "off");
    expect(executeRaw).toHaveBeenCalledWith(expect.anything(), "org-b", "off");
    expect(executeRaw).toHaveBeenLastCalledWith(expect.anything(), "", "off");
  });

  it("configures statement/idle-in-transaction timeouts and logs idle pool error events (M-08)", () => {
    const internal = prisma as unknown as {
      pool: Pool;
      logger: { error: (...args: unknown[]) => void };
    };
    expect(internal.pool.options.statement_timeout).toBe(30000);
    expect(internal.pool.options.idle_in_transaction_session_timeout).toBe(
      60000,
    );
    const errorSpy = vi
      .spyOn(internal.logger, "error")
      .mockImplementation(() => undefined);
    internal.pool.emit("error", new Error("idle client lost"));
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("idle client lost"),
      expect.any(String),
    );
  });
});
