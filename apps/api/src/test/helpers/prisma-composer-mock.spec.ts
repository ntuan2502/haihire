import { describe, expect, it } from "vitest";
import {
  createQueryBuilder,
  createMockTable,
  createMockPrismaService,
  evaluatePredicate,
  type ProxyRecord,
} from "./prisma-composer-mock";

interface TestItem {
  id: string;
  name: string;
  category: string;
  price: number;
  isActive: boolean;
  [key: string]: unknown;
}

describe("prisma-composer-mock helper", () => {
  const sampleData: TestItem[] = [
    { id: "1", name: "Apple", category: "Fruit", price: 10, isActive: true },
    { id: "2", name: "Banana", category: "Fruit", price: 5, isActive: false },
    {
      id: "3",
      name: "Carrot",
      category: "Vegetable",
      price: 8,
      isActive: true,
    },
    { id: "4", name: "Donut", category: "Bakery", price: 15, isActive: true },
  ];

  describe("evaluatePredicate", () => {
    it("evaluates eq and in operators with wrapResult", () => {
      const item: TestItem = {
        id: "1",
        name: "Apple",
        category: "Fruit",
        price: 10,
        isActive: true,
        role: "ADMIN",
      };
      expect(
        evaluatePredicate(item, (p: ProxyRecord) => p.role.eq("ADMIN")),
      ).toBe(true);
      expect(
        evaluatePredicate(item, (p: ProxyRecord) => p.role.eq("USER")),
      ).toBe(false);
      expect(
        evaluatePredicate(item, (p: ProxyRecord) =>
          p.role.in(["ADMIN", "SUPERADMIN"]),
        ),
      ).toBe(true);
    });

    it("evaluates direct boolean predicates", () => {
      const item: TestItem = {
        id: "1",
        name: "Apple",
        category: "Fruit",
        price: 10,
        isActive: true,
      };
      expect(evaluatePredicate(item, (r: TestItem) => r.price > 5)).toBe(true);
      expect(evaluatePredicate(item, (r: TestItem) => r.price > 20)).toBe(
        false,
      );
    });
  });

  describe("QueryBuilder", () => {
    it("supports select, where, all, first", async () => {
      const store = [...sampleData];
      const qb = createQueryBuilder(store);

      const allItems = await qb.all();
      expect(allItems).toHaveLength(4);

      const fruits = await qb
        .where((r: TestItem) => r.category === "Fruit")
        .all();
      expect(fruits).toHaveLength(2);

      const selected = await createQueryBuilder(store)
        .select("id", "name")
        .where((r: TestItem) => r.id === "1")
        .first();
      expect(selected).toEqual({ id: "1", name: "Apple" });

      const nonExistent = await createQueryBuilder(store)
        .where((r: TestItem) => r.id === "999")
        .first();
      expect(nonExistent).toBeNull();
    });

    it("supports update, create, count, delete", async () => {
      const store = [...sampleData];
      const qb = createQueryBuilder(store);

      const countBefore = await qb.count();
      expect(countBefore).toBe(4);

      const created = await qb.create({
        id: "5",
        name: "Eggplant",
        category: "Vegetable",
        price: 12,
        isActive: true,
      });
      expect(created.id).toBe("5");
      expect(store).toHaveLength(5);

      const updated = await createQueryBuilder(store)
        .where((r: TestItem) => r.id === "5")
        .update({ price: 14 });
      expect(updated?.price).toBe(14);

      const deleteRes = await createQueryBuilder(store)
        .where((r: TestItem) => r.id === "5")
        .delete();
      expect(deleteRes.count).toBe(1);
      expect(store).toHaveLength(4);
    });

    it("supports orderBy, skip, take", async () => {
      const store = [...sampleData];

      const sortedAsc = await createQueryBuilder(store)
        .orderBy("price", "asc")
        .all();
      expect(sortedAsc.map((i) => i.price)).toEqual([5, 8, 10, 15]);

      const sortedDesc = await createQueryBuilder(store)
        .orderBy("price", "desc")
        .all();
      expect(sortedDesc.map((i) => i.price)).toEqual([15, 10, 8, 5]);

      const paged = await createQueryBuilder(store)
        .orderBy("price", "asc")
        .skip(1)
        .take(2)
        .all();
      expect(paged.map((i) => i.price)).toEqual([8, 10]);
    });
  });

  describe("createMockTable", () => {
    it("creates an in-memory table supporting select, where, and create", async () => {
      const table = createMockTable<TestItem>(sampleData);
      expect(await table.count()).toBe(4);

      const item = await table
        .where((r: TestItem) => r.id === "2")
        .select("id", "price")
        .first();
      expect(item).toEqual({ id: "2", price: 5 });

      const newItem = await table.create({
        id: "6",
        name: "Fig",
        category: "Fruit",
        price: 20,
        isActive: true,
      });
      expect(newItem.id).toBe("6");
      expect(await table.count()).toBe(5);
    });

    it("sorts findMany orderBy numerically and by Date instead of string order", async () => {
      const mock = createMockPrismaService({
        candidate: [
          {
            id: "c1",
            orderIndex: 10,
            createdAt: new Date("2026-01-03T00:00:00Z"),
          },
          {
            id: "c2",
            orderIndex: 2,
            createdAt: new Date("2026-01-01T00:00:00Z"),
          },
          {
            id: "c3",
            orderIndex: 1,
            createdAt: new Date("2026-01-02T00:00:00Z"),
          },
        ],
      });

      const byNum = await (
        mock.candidate as unknown as {
          findMany: (args: unknown) => Promise<Array<{ id: string }>>;
        }
      ).findMany({ orderBy: { orderIndex: "asc" } });
      expect(byNum.map((r) => r.id)).toEqual(["c3", "c2", "c1"]);

      const byDateDesc = await (
        mock.candidate as unknown as {
          findMany: (args: unknown) => Promise<Array<{ id: string }>>;
        }
      ).findMany({ orderBy: { createdAt: "desc" } });
      expect(byDateDesc.map((r) => r.id)).toEqual(["c1", "c3", "c2"]);
    });

    it("supports Prisma array orderBy with { sort, nulls: 'last' | 'first' } and tie-breakers", async () => {
      const mock = createMockPrismaService({
        organizationMember: [
          {
            id: "m-null-1",
            organizationId: "org-3",
            lastAccessedAt: null,
            createdAt: new Date("2026-10-29T23:00:00Z"),
          },
          {
            id: "m-null-2",
            organizationId: "org-1",
            lastAccessedAt: null,
            createdAt: new Date("2026-10-29T23:00:00Z"),
          },
          {
            id: "m-recent",
            organizationId: "org-2",
            lastAccessedAt: new Date("2026-11-20T10:00:00Z"),
            createdAt: new Date("2026-10-29T23:00:00Z"),
          },
        ],
      });

      const rows = await (
        mock.organizationMember as unknown as {
          findMany: (
            args: unknown,
          ) => Promise<Array<{ organizationId: string }>>;
        }
      ).findMany({
        orderBy: [
          { lastAccessedAt: { sort: "desc", nulls: "last" } },
          { createdAt: "asc" },
          { organizationId: "asc" },
        ],
      });

      expect(rows.map((r) => r.organizationId)).toEqual([
        "org-2",
        "org-1",
        "org-3",
      ]);
    });

    it("rolls back store mutations when a $transaction callback throws", async () => {
      const mock = createMockPrismaService({
        job: [{ id: "j1", title: "Original Title" }],
      });

      await expect(
        mock.$transaction(async (tx) => {
          await (
            tx.job as unknown as {
              update: (args: unknown) => Promise<unknown>;
            }
          ).update({
            where: { id: "j1" },
            data: { title: "Mutated Title" },
          });
          await (
            tx.activityLog as unknown as {
              create: (args: unknown) => Promise<unknown>;
            }
          ).create({
            data: { id: "a1", action: "SHOULD_ROLLBACK" },
          });
          throw new Error("Simulated failure");
        }),
      ).rejects.toThrow("Simulated failure");

      const job = await (
        mock.job as unknown as {
          findFirst: (args: unknown) => Promise<{ title: string } | null>;
        }
      ).findFirst({ where: { id: "j1" } });
      expect(job?.title).toBe("Original Title");

      const logs = await (
        mock.activityLog as unknown as {
          findMany: () => Promise<unknown[]>;
        }
      ).findMany();
      expect(logs).toHaveLength(0);
    });

    it("supports composite unique key lookup in upsert and findUnique", async () => {
      const mock = createMockPrismaService({
        organizationMember: [
          {
            id: "mem-1",
            organizationId: "org-1",
            userId: "user-1",
            role: "MEMBER",
          },
        ],
      });

      const table = mock.organizationMember as unknown as {
        upsert: (args: unknown) => Promise<Record<string, unknown>>;
        findUnique: (args: unknown) => Promise<Record<string, unknown> | null>;
        findMany: () => Promise<Array<Record<string, unknown>>>;
      };

      const updated = await table.upsert({
        where: {
          organizationId_userId: { organizationId: "org-1", userId: "user-1" },
        },
        update: { role: "RECRUITER" },
        create: {
          id: "mem-dup",
          organizationId: "org-1",
          userId: "user-1",
          role: "ADMIN",
        },
      });

      expect(updated.role).toBe("RECRUITER");
      expect(await table.findMany()).toHaveLength(1);

      const found = await table.findUnique({
        where: {
          organizationId_userId: { organizationId: "org-1", userId: "user-1" },
        },
      });
      expect(found?.id).toBe("mem-1");

      const inserted = await table.upsert({
        where: {
          organizationId_userId: { organizationId: "org-1", userId: "user-2" },
        },
        update: { role: "RECRUITER" },
        create: {
          id: "mem-2",
          organizationId: "org-1",
          userId: "user-2",
          role: "INTERVIEWER",
        },
      });
      expect(inserted.id).toBe("mem-2");
      expect(await table.findMany()).toHaveLength(2);
    });

    it("matches populated nested relation filters and relation array predicates while allowing unpopulated flat mocks", async () => {
      const mock = createMockPrismaService({
        application: [
          {
            id: "app-active",
            organizationId: "org-1",
            candidate: { id: "c-1", deletedAt: null },
          },
          {
            id: "app-deleted-candidate",
            organizationId: "org-1",
            candidate: {
              id: "c-2",
              deletedAt: new Date("2026-11-01T00:00:00Z"),
            },
          },
          {
            id: "app-flat-unpopulated",
            organizationId: "org-1",
          },
        ],
        user: [
          {
            id: "u-1",
            memberships: [{ organizationId: "org-1", role: "ADMIN" }],
          },
          {
            id: "u-2",
            memberships: [{ organizationId: "org-2", role: "MEMBER" }],
          },
        ],
      });

      const appTable = mock.application as unknown as {
        findMany: (args: unknown) => Promise<Array<{ id: string }>>;
      };
      const matchedApps = await appTable.findMany({
        where: {
          organizationId: "org-1",
          candidate: { deletedAt: null },
        },
      });
      expect(matchedApps.map((a) => a.id)).toEqual([
        "app-active",
        "app-flat-unpopulated",
      ]);

      const userTable = mock.user as unknown as {
        findMany: (args: unknown) => Promise<Array<{ id: string }>>;
      };
      const org1Users = await userTable.findMany({
        where: { memberships: { some: { organizationId: "org-1" } } },
      });
      expect(org1Users.map((u) => u.id)).toEqual(["u-1"]);

      const nonOrg1Users = await userTable.findMany({
        where: { memberships: { none: { organizationId: "org-1" } } },
      });
      expect(nonOrg1Users.map((u) => u.id)).toEqual(["u-2"]);
    });

    it("implements startsWith, endsWith, nested not, strict null range guards, and fail-closed some/every quantifiers", async () => {
      const cutoff = new Date("2026-11-10T00:00:00Z");
      const mock = createMockPrismaService({
        organization: [
          { id: "org-active", name: "Alpha", deletedAt: null },
          {
            id: "org-deleted",
            name: "Beta",
            deletedAt: new Date("2026-11-01T00:00:00Z"),
          },
        ],
        organizationMember: [
          {
            id: "m-1",
            userId: "u-1",
            organizationId: "org-active",
            role: "ADMIN",
          },
          {
            id: "m-2",
            userId: "u-1",
            organizationId: "org-deleted",
            role: "MEMBER",
          },
        ],
        user: [
          { id: "u-1", email: "Alice.Dev@example.com" },
          { id: "u-no-rel", email: "Bob.Ops@example.org", memberships: null },
        ],
        candidate: [
          {
            id: "c-1",
            email: "alice@example.com",
            phone: "0901234567",
            deletedAt: null,
            stage: "APPLIED",
          },
          {
            id: "c-2",
            email: "bob@test.org",
            phone: null,
            deletedAt: new Date("2026-11-05T00:00:00Z"),
            stage: "REJECTED",
          },
          {
            id: "c-3",
            email: "carol@example.com",
            phone: "0988888567",
            deletedAt: new Date("2026-11-15T00:00:00Z"),
            stage: "HIRED",
          },
        ],
      });

      const candTable = mock.candidate as unknown as {
        findMany: (args: unknown) => Promise<Array<{ id: string }>>;
      };

      // startsWith / endsWith (case-sensitive & insensitive, null returns false)
      expect(
        (
          await candTable.findMany({
            where: { email: { startsWith: "ALICE", mode: "insensitive" } },
          })
        ).map((c) => c.id),
      ).toEqual(["c-1"]);

      expect(
        (
          await candTable.findMany({
            where: { phone: { endsWith: "567" } },
          })
        ).map((c) => c.id),
      ).toEqual(["c-1", "c-3"]);

      // Range operators must return false on null (no Number(null) === 0 coercion)
      expect(
        (
          await candTable.findMany({
            where: { deletedAt: { lt: cutoff } },
          })
        ).map((c) => c.id),
      ).toEqual(["c-2"]);

      expect(
        (
          await candTable.findMany({
            where: { deletedAt: { lte: new Date("2026-11-05T00:00:00Z") } },
          })
        ).map((c) => c.id),
      ).toEqual(["c-2"]);

      // Nested `not` object filters & Date `not`
      expect(
        (
          await candTable.findMany({
            where: { stage: { not: { equals: "REJECTED" } } },
          })
        ).map((c) => c.id),
      ).toEqual(["c-1", "c-3"]);

      expect(
        (
          await candTable.findMany({
            where: {
              deletedAt: {
                not: null,
                gt: cutoff,
              },
            },
          })
        ).map((c) => c.id),
      ).toEqual(["c-3"]);

      // Dynamic relation resolution on organizationMember -> organization & user -> memberships
      const memberTable = mock.organizationMember as unknown as {
        findMany: (args: unknown) => Promise<Array<{ id: string }>>;
      };
      expect(
        (
          await memberTable.findMany({
            where: { userId: "u-1", organization: { deletedAt: null } },
          })
        ).map((m) => m.id),
      ).toEqual(["m-1"]);

      // Explicit null array relation fails closed for `some` and `every`
      const userTable = mock.user as unknown as {
        findMany: (args: unknown) => Promise<Array<{ id: string }>>;
      };
      expect(
        (
          await userTable.findMany({
            where: { memberships: { some: { organizationId: "org-active" } } },
          })
        ).map((u) => u.id),
      ).toEqual(["u-1"]);

      expect(
        (
          await userTable.findMany({
            where: { memberships: { every: { userId: "u-1" } } },
          })
        ).map((u) => u.id),
      ).toEqual(["u-1"]);
    });

    it("throws P2025 on update/delete misses and propagates relation matchCtx in update/delete mutations", async () => {
      const mock = createMockPrismaService({
        organization: [{ id: "org-1", slug: "alpha", deletedAt: null }],
        candidate: [
          {
            id: "c-1",
            organizationId: "org-1",
            email: "alice@alpha.io",
            firstName: "Alice",
            deletedAt: null,
          },
          {
            id: "c-2",
            organizationId: "org-2",
            email: "bob@beta.io",
            firstName: "Bob",
            deletedAt: null,
          },
        ],
      });

      const cand = mock.candidate as unknown as {
        findMany: (args?: unknown) => Promise<Array<Record<string, unknown>>>;
        update: (args: unknown) => Promise<Record<string, unknown>>;
        updateMany: (args: unknown) => Promise<{ count: number }>;
        delete: (args: unknown) => Promise<Record<string, unknown>>;
        deleteMany: (args: unknown) => Promise<{ count: number }>;
      };

      await expect(
        cand.update({ where: { id: "missing" }, data: { firstName: "X" } }),
      ).rejects.toMatchObject({ code: "P2025" });

      await expect(
        cand.delete({ where: { id: "missing" } }),
      ).rejects.toMatchObject({ code: "P2025" });

      // Relation-filtered updateMany / deleteMany / update / delete using matchCtx
      const updatedCount = await cand.updateMany({
        where: { organization: { slug: "alpha" } },
        data: { firstName: "AliceUpdated" },
      });
      expect(updatedCount).toEqual({ count: 1 });
      const rowsAfterUpdate = await cand.findMany({ where: { id: "c-1" } });
      expect(rowsAfterUpdate[0]?.firstName).toBe("AliceUpdated");

      const deletedCount = await cand.deleteMany({
        where: { organization: { slug: "alpha" } },
      });
      expect(deletedCount).toEqual({ count: 1 });
      const surviving = await cand.findMany();
      expect(surviving).toHaveLength(1);
      expect(surviving[0]?.id).toBe("c-2");
    });

    it("enforces unique & partial unique constraints with P2002 and supports createMany skipDuplicates", async () => {
      const mock = createMockPrismaService({
        candidate: [
          {
            id: "c-active",
            organizationId: "org-1",
            email: "Alice@Test.io",
            deletedAt: null,
          },
          {
            id: "c-trashed",
            organizationId: "org-1",
            email: "trashed@test.io",
            deletedAt: new Date(),
          },
        ],
        application: [],
      });

      const cand = mock.candidate as unknown as {
        findFirst: (args: unknown) => Promise<Record<string, unknown> | null>;
        create: (args: unknown) => Promise<Record<string, unknown>>;
        createMany: (args: unknown) => Promise<{ count: number }>;
        update: (args: unknown) => Promise<Record<string, unknown>>;
        updateMany: (args: unknown) => Promise<{ count: number }>;
      };

      // Case-insensitive active email conflict throws P2002
      await expect(
        cand.create({
          data: {
            id: "c-dup",
            organizationId: "org-1",
            email: "alice@test.io",
            deletedAt: null,
          },
        }),
      ).rejects.toMatchObject({ code: "P2002" });

      // Re-creating a soft-deleted email succeeds (partial unique WHERE deletedAt IS NULL)
      await expect(
        cand.create({
          data: {
            id: "c-recreated",
            organizationId: "org-1",
            email: "trashed@test.io",
            deletedAt: null,
          },
        }),
      ).resolves.toMatchObject({ id: "c-recreated" });

      // Updating a record into another active record's email throws P2002 without mutating target
      await expect(
        cand.update({
          where: { id: "c-recreated" },
          data: { email: "ALICE@TEST.IO" },
        }),
      ).rejects.toMatchObject({ code: "P2002" });
      const unchangedRecreated = await cand.findFirst({
        where: { id: "c-recreated" },
      });
      expect(unchangedRecreated?.email).toBe("trashed@test.io");

      // updateMany validates active uniqueness before mutating any row
      await expect(
        cand.updateMany({
          where: { id: "c-trashed" },
          data: { deletedAt: null, email: "alice@test.io" },
        }),
      ).rejects.toMatchObject({ code: "P2002" });
      const stillTrashed = await cand.findFirst({
        where: { id: "c-trashed" },
      });
      expect(stillTrashed?.deletedAt).toBeInstanceOf(Date);
      expect(stillTrashed?.email).toBe("trashed@test.io");

      // createMany with skipDuplicates skips violating row cleanly
      const batch = await cand.createMany({
        data: [
          { id: "c-skip", organizationId: "org-1", email: "alice@test.io" },
          { id: "c-ok", organizationId: "org-1", email: "fresh@test.io" },
        ],
        skipDuplicates: true,
      });
      expect(batch).toEqual({ count: 1 });
    });

    it("deep-clones nested JSON/arrays on $transaction rollback and exposes tx, RLS helpers, and raw stubs", async () => {
      const orgRows = [
        {
          id: "org-1",
          slug: "alpha",
          meta: { settings: { theme: "dark" }, tags: ["a"] },
        },
      ];
      const mock = createMockPrismaService(
        { organization: orgRows },
        { rawSql: true },
      );

      expect(mock.tx).toBe(mock);
      await expect(mock.$executeRaw`SELECT 1`).resolves.toBe(0);
      await expect(mock.$queryRaw`SELECT 1`).resolves.toEqual([]);

      await expect(
        mock.$transaction(async (txClient) => {
          expect((txClient as unknown as { tx: unknown }).tx).toBe(txClient);
          const orgTable = (
            txClient as unknown as {
              organization: {
                findFirst: (args: unknown) => Promise<{
                  meta: { settings: { theme: string }; tags: string[] };
                } | null>;
              };
            }
          ).organization;
          // Mutate nested fields in-place inside transaction before failing
          orgRows[0].meta.settings.theme = "mutated";
          orgRows[0].meta.tags.push("mutated-tag");
          expect(
            (await orgTable.findFirst({ where: { id: "org-1" } }))?.meta
              .settings.theme,
          ).toBe("mutated");
          throw new Error("Force rollback");
        }),
      ).rejects.toThrow("Force rollback");

      // Nested properties restored cleanly (structuredClone rollback)
      expect(orgRows[0].meta).toEqual({
        settings: { theme: "dark" },
        tags: ["a"],
      });

      // RLS context propagation & cross-context guards
      await mock.withTenantRls("org-1", async (rlsTx) => {
        expect(
          (
            rlsTx as unknown as {
              getCurrentTenantContext: () => {
                tenantOrgId: string | null;
                bypassRls: boolean;
              };
            }
          ).getCurrentTenantContext(),
        ).toEqual({ tenantOrgId: "org-1", bypassRls: false });

        await expect(
          (
            rlsTx as unknown as {
              withSystemRlsBypass: (fn: () => Promise<void>) => Promise<void>;
            }
          ).withSystemRlsBypass(async () => {}),
        ).rejects.toThrow("Cannot enable system RLS bypass");
      });

      await mock.withSystemRlsBypass(async (sysTx) => {
        expect(
          (
            sysTx as unknown as {
              getCurrentTenantContext: () => {
                tenantOrgId: string | null;
                bypassRls: boolean;
              };
            }
          ).getCurrentTenantContext(),
        ).toEqual({ tenantOrgId: null, bypassRls: true });
      });
    });

    it("enforces empty registered to-one relation filters, emailLog.template relation, and tx-scoped tenant RLS separation", async () => {
      const relMock = createMockPrismaService({
        organization: [],
        candidate: [
          { id: "c-orphan", organizationId: "org-missing", deletedAt: null },
        ],
        emailTemplate: [{ id: "tpl-1", isSystem: true, type: "OFFER" }],
        emailLog: [{ id: "log-1", templateId: "tpl-1" }],
      });

      // Empty registered to-one table must reject positive relation predicate
      const orphanMatches = await relMock.candidate.findMany({
        where: { organization: { deletedAt: null } },
      });
      expect(orphanMatches).toHaveLength(0);

      // emailLog.template relation filter resolves via templateId FK
      const matchedLogs = await (
        relMock as unknown as {
          emailLog: { findMany: (args: unknown) => Promise<unknown[]> };
        }
      ).emailLog.findMany({
        where: { template: { isSystem: true } },
      });
      expect(matchedLogs).toHaveLength(1);

      // Ambient runWithTenantContext outside a tx does NOT block starting a new withTenantRls for another org
      await expect(
        relMock.runWithTenantContext("org-a", () =>
          relMock.withTenantRls("org-b", async () => "ok"),
        ),
      ).resolves.toBe("ok");

      // Inside an active tenant tx, ambient runWithTenantContext override must NOT bypass switching guard
      await expect(
        relMock.withTenantRls("org-a", async () =>
          relMock.runWithTenantContext("org-b", () =>
            relMock.withTenantRls("org-b", async () => "bad"),
          ),
        ),
      ).rejects.toThrow("Cannot switch tenant RLS context");
    });
  });
});
