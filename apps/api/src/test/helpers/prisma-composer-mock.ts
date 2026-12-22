import { AsyncLocalStorage } from "node:async_hooks";
import { vi } from "vitest";
import type { PrismaService } from "../../prisma/prisma.service";

export type MockRecord = Record<string, unknown>;

export interface ProxyField {
  eq: (target: unknown) => { and: (other: unknown) => unknown; value: boolean };
  in: (targets: unknown[]) => {
    and: (other: unknown) => unknown;
    value: boolean;
  };
  is: (target: unknown) => { and: (other: unknown) => unknown; value: boolean };
  neq: (target: unknown) => {
    and: (other: unknown) => unknown;
    value: boolean;
  };
  gte: (target: unknown) => {
    and: (other: unknown) => unknown;
    value: boolean;
  };
  lte: (target: unknown) => {
    and: (other: unknown) => unknown;
    value: boolean;
  };
  gt: (target: unknown) => { and: (other: unknown) => unknown; value: boolean };
  lt: (target: unknown) => { and: (other: unknown) => unknown; value: boolean };
  isNull: () => { and: (other: unknown) => unknown; value: boolean };
  isNotNull: () => { and: (other: unknown) => unknown; value: boolean };
}

export type ProxyRecord = Record<string, ProxyField>;

export type PredicateFn<T = MockRecord> =
  ((proxy: ProxyRecord) => unknown) | ((record: T) => boolean);

export interface QueryBuilder<T = MockRecord> {
  select(...fields: string[]): QueryBuilder<T>;
  where(predicate: PredicateFn<T>): QueryBuilder<T>;
  all(): Promise<T[]>;
  first(): Promise<T | null>;
  update(patch: Partial<T>): Promise<T | null>;
  updateAll(patch: Partial<T>): Promise<T[]>;
  create(data: Partial<T>): Promise<T>;
  upsert(args: {
    create: Partial<T>;
    update: Partial<T>;
    conflictOn?: Record<string, unknown>;
  }): Promise<T>;
  count(): Promise<number>;
  delete(): Promise<{ count: number }>;
  deleteAll(): Promise<{ count: number }>;
  orderBy(field: string, direction?: "asc" | "desc"): QueryBuilder<T>;
  skip(n: number): QueryBuilder<T>;
  take(n: number): QueryBuilder<T>;
}

export interface MockTable<T = MockRecord> {
  // Legacy query builder methods
  select(...fields: string[]): QueryBuilder<T>;
  where(predicate: PredicateFn<T>): QueryBuilder<T>;
  create(data: Partial<T> | { data: Partial<T> }): Promise<T>;
  createMany(args?: {
    data: Array<Partial<T>>;
    skipDuplicates?: boolean;
  }): Promise<{ count: number }>;
  upsert(args: {
    create: Partial<T>;
    update: Partial<T>;
    conflictOn?: Record<string, unknown>;
    where?: Record<string, unknown>;
  }): Promise<T>;
  count(args?: { where?: unknown }): Promise<number>;
  groupBy(args: {
    by: string[];
    where?: unknown;
    _count?: boolean | Record<string, boolean>;
  }): Promise<Array<Record<string, unknown>>>;
  store: T[];
  // Canonical Prisma Client methods
  findMany(args?: {
    where?: unknown;
    select?: unknown;
    include?: unknown;
    skip?: number;
    take?: number;
    orderBy?: unknown;
  }): Promise<T[]>;
  findFirst(args?: {
    where?: unknown;
    select?: unknown;
    include?: unknown;
    orderBy?: unknown;
  }): Promise<T | null>;
  findUnique(args?: {
    where?: unknown;
    select?: unknown;
    include?: unknown;
  }): Promise<T | null>;
  update(args: Partial<T> | { where?: unknown; data: Partial<T> }): Promise<T>;
  updateMany(args?: {
    where?: unknown;
    data: Partial<T>;
  }): Promise<{ count: number }>;
  updateManyAndReturn(args?: {
    where?: unknown;
    data: Partial<T>;
    select?: unknown;
    include?: unknown;
  }): Promise<T[]>;
  delete(args: { where: unknown }): Promise<T>;
  deleteMany(args?: { where?: unknown }): Promise<{ count: number }>;
}

interface WrappedResult {
  and: (other: WrappedResult | boolean) => WrappedResult;
  value: boolean;
}

function wrapResult(val: boolean): WrappedResult {
  return {
    and: (other: WrappedResult | boolean) =>
      wrapResult(val && (typeof other === "boolean" ? other : other.value)),
    value: val,
  };
}

export function evaluatePredicate<T extends MockRecord>(
  item: T,
  pred?: ((proxy: ProxyRecord) => unknown) | ((record: NoInfer<T>) => boolean),
): boolean {
  if (!pred) return true;

  const proxy = new Proxy({} as Record<string, unknown>, {
    get: (_, prop: string) => {
      const fieldVal = item[prop];
      return {
        eq: (target: unknown) => wrapResult(fieldVal === target),
        in: (targets: unknown[]) =>
          wrapResult(Array.isArray(targets) && targets.includes(fieldVal)),
        is: (target: unknown) => wrapResult(fieldVal === target),
        neq: (target: unknown) => wrapResult(fieldVal !== target),
        gte: (target: unknown) =>
          wrapResult(
            fieldVal !== undefined &&
              fieldVal !== null &&
              (fieldVal as number | string | Date) >=
                (target as number | string | Date),
          ),
        lte: (target: unknown) =>
          wrapResult(
            fieldVal !== undefined &&
              fieldVal !== null &&
              (fieldVal as number | string | Date) <=
                (target as number | string | Date),
          ),
        gt: (target: unknown) =>
          wrapResult(
            fieldVal !== undefined &&
              fieldVal !== null &&
              (fieldVal as number | string | Date) >
                (target as number | string | Date),
          ),
        lt: (target: unknown) =>
          wrapResult(
            fieldVal !== undefined &&
              fieldVal !== null &&
              (fieldVal as number | string | Date) <
                (target as number | string | Date),
          ),
        isNull: () => wrapResult(fieldVal === null || fieldVal === undefined),
        isNotNull: () =>
          wrapResult(fieldVal !== null && fieldVal !== undefined),
      };
    },
  });

  try {
    const res = (pred as (p: unknown) => unknown)(proxy);
    if (res && typeof res === "object" && "value" in res) {
      return Boolean((res as { value: boolean }).value);
    }
  } catch {
    // Fall back to direct invocation
  }

  try {
    const directRes = (pred as (r: T) => boolean)(item);
    if (typeof directRes === "boolean") {
      return directRes;
    }
  } catch {
    // If evaluation fails, default to match
  }

  return true;
}

interface QueryBuilderState {
  fields: string[];
  predicates: PredicateFn<MockRecord>[];
  sortField?: string;
  sortDirection: "asc" | "desc";
  skipCount?: number;
  takeCount?: number;
}

function projectRecord<T>(record: T, fields: string[]): T {
  if (fields.length === 0) {
    return { ...record };
  }
  const result: Record<string, unknown> = {};
  const rec = record as unknown as Record<string, unknown>;
  for (const f of fields) {
    if (f in rec) {
      result[f] = rec[f];
    }
  }
  return result as unknown as T;
}

export function createQueryBuilder<T = MockRecord>(
  store: T[],
  state: QueryBuilderState = {
    fields: [],
    predicates: [],
    sortDirection: "asc",
  },
): QueryBuilder<T> {
  return {
    select(...fields: string[]): QueryBuilder<T> {
      return createQueryBuilder(store, {
        ...state,
        fields: [...state.fields, ...fields],
      });
    },

    where(predicate: PredicateFn<T>): QueryBuilder<T> {
      return createQueryBuilder(store, {
        ...state,
        predicates: [
          ...state.predicates,
          predicate as unknown as PredicateFn<MockRecord>,
        ],
      });
    },

    async all(): Promise<T[]> {
      let filtered = store.filter((item) =>
        state.predicates.every((p) => evaluatePredicate(item as MockRecord, p)),
      );

      if (state.sortField) {
        const sf = state.sortField;
        const dir = state.sortDirection === "desc" ? -1 : 1;
        filtered = [...filtered].sort((a, b) => {
          const valA = (a as MockRecord)[sf];
          const valB = (b as MockRecord)[sf];
          if (valA === valB) return 0;
          if (valA === undefined || valA === null) return 1;
          if (valB === undefined || valB === null) return -1;
          return valA > valB ? dir : -dir;
        });
      }

      if (state.skipCount && state.skipCount > 0) {
        filtered = filtered.slice(state.skipCount);
      }

      if (state.takeCount !== undefined && state.takeCount >= 0) {
        filtered = filtered.slice(0, state.takeCount);
      }

      return filtered.map((item) => projectRecord(item, state.fields));
    },

    async first(): Promise<T | null> {
      let filtered = store.filter((item) =>
        state.predicates.every((p) => evaluatePredicate(item as MockRecord, p)),
      );

      if (state.sortField) {
        const sf = state.sortField;
        const dir = state.sortDirection === "desc" ? -1 : 1;
        filtered = [...filtered].sort((a, b) => {
          const valA = (a as MockRecord)[sf];
          const valB = (b as MockRecord)[sf];
          if (valA === valB) return 0;
          if (valA === undefined || valA === null) return 1;
          if (valB === undefined || valB === null) return -1;
          return valA > valB ? dir : -dir;
        });
      }

      if (state.skipCount && state.skipCount > 0) {
        filtered = filtered.slice(state.skipCount);
      }

      const match = filtered[0];
      if (!match) return null;
      return projectRecord(match, state.fields);
    },

    async update(patch: Partial<T>): Promise<T | null> {
      const match = store.find((item) =>
        state.predicates.every((p) => evaluatePredicate(item as MockRecord, p)),
      );
      if (match) {
        Object.assign(match, patch);
        return projectRecord(match, state.fields);
      }
      return null;
    },

    async updateAll(patch: Partial<T>): Promise<T[]> {
      const updatedRows: T[] = [];
      for (const item of store) {
        if (
          state.predicates.every((p) =>
            evaluatePredicate(item as MockRecord, p),
          )
        ) {
          Object.assign(item as object, patch);
          updatedRows.push(projectRecord(item, state.fields));
        }
      }
      return updatedRows;
    },

    async create(data: Partial<T>): Promise<T> {
      const record = { ...data } as T;
      store.push(record);
      return projectRecord(record, state.fields);
    },

    async upsert(args: {
      create: Partial<T>;
      update: Partial<T>;
      conflictOn?: Record<string, unknown>;
    }): Promise<T> {
      let match: T | undefined;
      if (args.conflictOn) {
        match = store.find((item) =>
          Object.entries(args.conflictOn!).every(
            ([k, v]) => (item as MockRecord)[k] === v,
          ),
        );
      }
      if (match) {
        Object.assign(match, args.update);
        return match;
      } else {
        const record = { ...args.create } as T;
        store.push(record);
        return record;
      }
    },
    async count(): Promise<number> {
      const filtered = store.filter((item) =>
        state.predicates.every((p) => evaluatePredicate(item as MockRecord, p)),
      );
      return filtered.length;
    },

    async delete(): Promise<{ count: number }> {
      let removedCount = 0;
      for (let i = store.length - 1; i >= 0; i--) {
        const item = store[i];
        if (
          item &&
          state.predicates.every((p) =>
            evaluatePredicate(item as MockRecord, p),
          )
        ) {
          store.splice(i, 1);
          removedCount++;
        }
      }
      return { count: removedCount };
    },

    async deleteAll(): Promise<{ count: number }> {
      let removedCount = 0;
      for (let i = store.length - 1; i >= 0; i--) {
        const item = store[i];
        if (
          item &&
          state.predicates.every((p) =>
            evaluatePredicate(item as MockRecord, p),
          )
        ) {
          store.splice(i, 1);
          removedCount++;
        }
      }
      return { count: removedCount };
    },

    orderBy(field: string, direction: "asc" | "desc" = "asc"): QueryBuilder<T> {
      return createQueryBuilder(store, {
        ...state,
        sortField: field,
        sortDirection: direction,
      });
    },

    skip(n: number): QueryBuilder<T> {
      return createQueryBuilder(store, {
        ...state,
        skipCount: n,
      });
    },

    take(n: number): QueryBuilder<T> {
      return createQueryBuilder(store, {
        ...state,
        takeCount: n,
      });
    },
  };
}

const SCALAR_FILTER_KEYS = new Set([
  "in",
  "notIn",
  "equals",
  "not",
  "contains",
  "startsWith",
  "endsWith",
  "mode",
  "gte",
  "lte",
  "gt",
  "lt",
]);

type RelationResolver = (
  modelName: string,
  item: MockRecord,
  relKey: string,
) => unknown;

interface MatchContext {
  modelName?: string;
  resolveRelation?: RelationResolver;
}

interface RelationSpec {
  kind: "one" | "many";
  table: string;
  fk: string;
  ref?: string;
}

const MODEL_RELATION_SPECS: Record<string, Record<string, RelationSpec>> = {
  organization: {
    owner: { kind: "one", table: "user", fk: "ownerId" },
    jobs: { kind: "many", table: "job", fk: "organizationId" },
    candidates: { kind: "many", table: "candidate", fk: "organizationId" },
    applications: {
      kind: "many",
      table: "application",
      fk: "organizationId",
    },
    interviews: { kind: "many", table: "interview", fk: "organizationId" },
    trackingClicks: {
      kind: "many",
      table: "trackingClick",
      fk: "organizationId",
    },
    inviteLinks: { kind: "many", table: "inviteLink", fk: "organizationId" },
    inviteLinkUsages: {
      kind: "many",
      table: "inviteLinkUsage",
      fk: "organizationId",
    },
    members: {
      kind: "many",
      table: "organizationMember",
      fk: "organizationId",
    },
    documents: {
      kind: "many",
      table: "candidateDocument",
      fk: "organizationId",
    },
    trackingLinks: {
      kind: "many",
      table: "trackingLink",
      fk: "organizationId",
    },
    rolePermissions: {
      kind: "many",
      table: "organizationRolePermission",
      fk: "organizationId",
    },
    auditLogs: {
      kind: "many",
      table: "organizationAuditLog",
      fk: "organizationId",
    },
    applicationNotes: {
      kind: "many",
      table: "applicationNote",
      fk: "organizationId",
    },
    candidateNotes: {
      kind: "many",
      table: "candidateNote",
      fk: "organizationId",
    },
    pipelineStages: {
      kind: "many",
      table: "pipelineStage",
      fk: "organizationId",
    },
    storedFiles: { kind: "many", table: "storedFile", fk: "organizationId" },
    notifications: {
      kind: "many",
      table: "notification",
      fk: "organizationId",
    },
    emailLogs: { kind: "many", table: "emailLog", fk: "organizationId" },
  },
  user: {
    ownedOrganizations: {
      kind: "many",
      table: "organization",
      fk: "ownerId",
    },
    memberships: { kind: "many", table: "organizationMember", fk: "userId" },
    jobs: { kind: "many", table: "job", fk: "createdById" },
    inviteLinks: { kind: "many", table: "inviteLink", fk: "createdById" },
    inviteLinkUsages: {
      kind: "many",
      table: "inviteLinkUsage",
      fk: "userId",
    },
    trackingLinks: { kind: "many", table: "trackingLink", fk: "createdById" },
    assignedInterviews: {
      kind: "many",
      table: "interview",
      fk: "interviewerId",
    },
    sessions: { kind: "many", table: "userSession", fk: "userId" },
    securityLogs: { kind: "many", table: "userSecurityLog", fk: "userId" },
    actionTokens: { kind: "many", table: "userActionToken", fk: "userId" },
    notifications: { kind: "many", table: "notification", fk: "userId" },
  },
  organizationMember: {
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    user: { kind: "one", table: "user", fk: "userId" },
  },
  organizationRolePermission: {
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
  },
  inviteLink: {
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    createdBy: { kind: "one", table: "user", fk: "createdById" },
    usages: { kind: "many", table: "inviteLinkUsage", fk: "inviteLinkId" },
  },
  inviteLinkUsage: {
    inviteLink: { kind: "one", table: "inviteLink", fk: "inviteLinkId" },
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    user: { kind: "one", table: "user", fk: "userId" },
  },
  candidate: {
    applications: { kind: "many", table: "application", fk: "candidateId" },
    documents: {
      kind: "many",
      table: "candidateDocument",
      fk: "candidateId",
    },
    candidateNotes: {
      kind: "many",
      table: "candidateNote",
      fk: "candidateId",
    },
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    emailLogs: { kind: "many", table: "emailLog", fk: "candidateId" },
    activityLogs: { kind: "many", table: "activityLog", fk: "candidateId" },
    resumeFile: { kind: "one", table: "storedFile", fk: "resumeFileId" },
  },
  application: {
    job: { kind: "one", table: "job", fk: "jobId" },
    candidate: { kind: "one", table: "candidate", fk: "candidateId" },
    interviews: { kind: "many", table: "interview", fk: "applicationId" },
    applicationNotes: {
      kind: "many",
      table: "applicationNote",
      fk: "applicationId",
    },
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    pipelineStage: { kind: "one", table: "pipelineStage", fk: "stageId" },
    trackingLink: {
      kind: "one",
      table: "trackingLink",
      fk: "trackingLinkId",
    },
    emailLogs: { kind: "many", table: "emailLog", fk: "applicationId" },
    activityLogs: { kind: "many", table: "activityLog", fk: "applicationId" },
    aiEvaluation: {
      kind: "one",
      table: "applicationAiEvaluation",
      fk: "id",
      ref: "applicationId",
    },
    resumeFile: { kind: "one", table: "storedFile", fk: "resumeFileId" },
  },
  job: {
    applications: { kind: "many", table: "application", fk: "jobId" },
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    createdBy: { kind: "one", table: "user", fk: "createdById" },
    pipelineStages: { kind: "many", table: "pipelineStage", fk: "jobId" },
    trackingLinks: { kind: "many", table: "trackingLink", fk: "jobId" },
  },
  interview: {
    application: { kind: "one", table: "application", fk: "applicationId" },
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    interviewerUser: { kind: "one", table: "user", fk: "interviewerId" },
  },
  trackingLink: {
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    job: { kind: "one", table: "job", fk: "jobId" },
    createdBy: { kind: "one", table: "user", fk: "createdById" },
    applications: {
      kind: "many",
      table: "application",
      fk: "trackingLinkId",
    },
    clicks: { kind: "many", table: "trackingClick", fk: "trackingLinkId" },
  },
  trackingClick: {
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    trackingLink: {
      kind: "one",
      table: "trackingLink",
      fk: "trackingLinkId",
    },
  },
  candidateDocument: {
    candidate: { kind: "one", table: "candidate", fk: "candidateId" },
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    storedFile: { kind: "one", table: "storedFile", fk: "storedFileId" },
  },
  applicationNote: {
    application: { kind: "one", table: "application", fk: "applicationId" },
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
  },
  candidateNote: {
    candidate: { kind: "one", table: "candidate", fk: "candidateId" },
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
  },
  pipelineStage: {
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    job: { kind: "one", table: "job", fk: "jobId" },
    applications: { kind: "many", table: "application", fk: "stageId" },
  },
  notification: {
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    user: { kind: "one", table: "user", fk: "userId" },
  },
  userSession: {
    user: { kind: "one", table: "user", fk: "userId" },
  },
  userActionToken: {
    user: { kind: "one", table: "user", fk: "userId" },
  },
  emailLog: {
    organization: {
      kind: "one",
      table: "organization",
      fk: "organizationId",
    },
    candidate: { kind: "one", table: "candidate", fk: "candidateId" },
    application: { kind: "one", table: "application", fk: "applicationId" },
    template: { kind: "one", table: "emailTemplate", fk: "templateId" },
  },
};

const RELATION_TARGET_MODEL: Record<
  string,
  Record<string, string>
> = Object.fromEntries(
  Object.entries(MODEL_RELATION_SPECS).map(([model, rels]) => [
    model,
    Object.fromEntries(
      Object.entries(rels).map(([relKey, spec]) => [relKey, spec.table]),
    ),
  ]),
);

function matchStringFilter(
  raw: unknown,
  targetRaw: unknown,
  insensitive: boolean,
  op: "contains" | "startsWith" | "endsWith",
): boolean {
  if (typeof raw !== "string" && typeof raw !== "number") return false;
  const haystack = insensitive ? String(raw).toLowerCase() : String(raw);
  const needle = insensitive
    ? String(targetRaw ?? "").toLowerCase()
    : String(targetRaw ?? "");
  if (op === "contains") return haystack.includes(needle);
  if (op === "startsWith") return haystack.startsWith(needle);
  return haystack.endsWith(needle);
}

function toComparableNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) {
    const ms = raw.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
    const ts = Date.parse(trimmed);
    return Number.isNaN(ts) ? null : ts;
  }
  return null;
}

const tableRelationMeta = new WeakMap<
  object,
  { modelName: string; resolveRelation: RelationResolver }
>();

function inferChildModel(
  modelName: string | undefined,
  key: string,
): string | undefined {
  if (!modelName) return undefined;
  return RELATION_TARGET_MODEL[modelName]?.[key];
}

function resolveFieldOrRelation(
  item: MockRecord,
  key: string,
  context?: MatchContext,
): unknown {
  if (item[key] !== undefined) return item[key];
  if (context?.modelName && context?.resolveRelation) {
    return context.resolveRelation(context.modelName, item, key);
  }
  return undefined;
}

function isCompositeUniqueWhereKey(
  key: string,
  val: Record<string, unknown>,
): boolean {
  const keys = Object.keys(val);
  if (keys.length < 2 || !key.includes("_")) return false;
  const parts = key.split("_");
  return keys.every(
    (k) =>
      parts.includes(k) ||
      key.startsWith(`${k}_`) ||
      key.includes(`_${k}_`) ||
      key.endsWith(`_${k}`),
  );
}

export function matchPrismaWhere<T extends MockRecord>(
  item: T,
  where?: unknown,
  context?: MatchContext,
): boolean {
  if (!where || typeof where !== "object") return true;
  for (const [key, val] of Object.entries(where as Record<string, unknown>)) {
    if (key === "AND") {
      const arr = Array.isArray(val) ? val : [val];
      if (!arr.every((w) => matchPrismaWhere(item, w, context))) return false;
      continue;
    }
    if (key === "OR") {
      const arr = Array.isArray(val) ? val : [val];
      if (!arr.some((w) => matchPrismaWhere(item, w, context))) return false;
      continue;
    }
    if (key === "NOT") {
      const arr = Array.isArray(val) ? val : [val];
      if (arr.some((w) => matchPrismaWhere(item, w, context))) return false;
      continue;
    }
    const itemVal = resolveFieldOrRelation(item, key, context);
    if (val === null) {
      if (itemVal !== null && itemVal !== undefined) return false;
      continue;
    }
    if (typeof val === "object" && !(val instanceof Date)) {
      if (!Array.isArray(val)) {
        const objVal = val as Record<string, unknown>;
        const objKeys = Object.keys(objVal);
        const hasScalarOperator = objKeys.some((k) =>
          SCALAR_FILTER_KEYS.has(k),
        );
        if (!hasScalarOperator && objKeys.length > 0) {
          if (itemVal === undefined && isCompositeUniqueWhereKey(key, objVal)) {
            if (!matchPrismaWhere(item, objVal, context)) return false;
            continue;
          }
          const childCtx: MatchContext | undefined = context?.resolveRelation
            ? {
                modelName: inferChildModel(context.modelName, key),
                resolveRelation: context.resolveRelation,
              }
            : undefined;
          const hasQuantifier =
            "some" in objVal || "every" in objVal || "none" in objVal;
          if (hasQuantifier) {
            if (!Array.isArray(itemVal)) {
              if ("some" in objVal || "every" in objVal) return false;
              continue;
            }
            if (
              "some" in objVal &&
              !itemVal.some((child) =>
                matchPrismaWhere(child as MockRecord, objVal.some, childCtx),
              )
            ) {
              return false;
            }
            if (
              "none" in objVal &&
              itemVal.some((child) =>
                matchPrismaWhere(child as MockRecord, objVal.none, childCtx),
              )
            ) {
              return false;
            }
            if (
              "every" in objVal &&
              !itemVal.every((child) =>
                matchPrismaWhere(child as MockRecord, objVal.every, childCtx),
              )
            ) {
              return false;
            }
            continue;
          }
          if ("is" in objVal) {
            if (objVal.is === null) {
              if (itemVal !== null && itemVal !== undefined) return false;
            } else if (
              itemVal === null ||
              (itemVal !== undefined &&
                !matchPrismaWhere(itemVal as MockRecord, objVal.is, childCtx))
            ) {
              return false;
            }
            continue;
          }
          if ("isNot" in objVal) {
            if (objVal.isNot === null) {
              if (itemVal === null) return false;
            } else if (
              itemVal &&
              typeof itemVal === "object" &&
              matchPrismaWhere(itemVal as MockRecord, objVal.isNot, childCtx)
            ) {
              return false;
            }
            continue;
          }
          if (itemVal === null) return false;
          if (
            itemVal &&
            typeof itemVal === "object" &&
            !(itemVal instanceof Date)
          ) {
            if (!matchPrismaWhere(itemVal as MockRecord, objVal, childCtx))
              return false;
          }
          continue;
        }
      }
      const v = val as Record<string, unknown>;
      if ("in" in v && (!Array.isArray(v.in) || !v.in.includes(itemVal)))
        return false;
      if ("notIn" in v && Array.isArray(v.notIn) && v.notIn.includes(itemVal))
        return false;
      if ("equals" in v) {
        if (v.equals === null) {
          if (itemVal !== null && itemVal !== undefined) return false;
        } else if (itemVal instanceof Date && v.equals instanceof Date) {
          if (itemVal.getTime() !== v.equals.getTime()) return false;
        } else if (itemVal !== v.equals) {
          return false;
        }
      }
      if ("not" in v) {
        if (v.not === null) {
          if (itemVal === null || itemVal === undefined) return false;
        } else if (typeof v.not === "object" && !(v.not instanceof Date)) {
          if (matchPrismaWhere({ __val: itemVal }, { __val: v.not })) {
            return false;
          }
        } else if (v.not instanceof Date) {
          if (itemVal instanceof Date && itemVal.getTime() === v.not.getTime())
            return false;
        } else if (itemVal === v.not) {
          return false;
        }
      }
      const insensitive = v.mode === "insensitive";
      if (
        "contains" in v &&
        !matchStringFilter(itemVal, v.contains, insensitive, "contains")
      ) {
        return false;
      }
      if (
        "startsWith" in v &&
        !matchStringFilter(itemVal, v.startsWith, insensitive, "startsWith")
      ) {
        return false;
      }
      if (
        "endsWith" in v &&
        !matchStringFilter(itemVal, v.endsWith, insensitive, "endsWith")
      ) {
        return false;
      }
      const hasRange = "gte" in v || "lte" in v || "gt" in v || "lt" in v;
      if (hasRange) {
        const lhs = toComparableNumber(itemVal);
        if (lhs === null) return false;
        if ("gte" in v) {
          const rhs = toComparableNumber(v.gte);
          if (rhs === null || !(lhs >= rhs)) return false;
        }
        if ("lte" in v) {
          const rhs = toComparableNumber(v.lte);
          if (rhs === null || !(lhs <= rhs)) return false;
        }
        if ("gt" in v) {
          const rhs = toComparableNumber(v.gt);
          if (rhs === null || !(lhs > rhs)) return false;
        }
        if ("lt" in v) {
          const rhs = toComparableNumber(v.lt);
          if (rhs === null || !(lhs < rhs)) return false;
        }
      }
      continue;
    }
    if (itemVal instanceof Date && val instanceof Date) {
      if (itemVal.getTime() !== val.getTime()) return false;
      continue;
    }
    if (itemVal !== val) return false;
  }
  return true;
}

export function projectPrismaSelect<T>(item: T, select?: unknown): T {
  if (!select || typeof select !== "object") return { ...item };
  const res: Record<string, unknown> = {};
  const itemObj = item as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(select as Record<string, unknown>)) {
    if (v) res[k] = itemObj[k];
  }
  return res as unknown as T;
}

export function applyPrismaPatch<T extends object>(
  target: T,
  patch?: unknown,
): void {
  if (!patch || typeof patch !== "object") return;
  const targetObj = target as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      !(v instanceof Date)
    ) {
      const obj = v as Record<string, unknown>;
      if ("increment" in obj && typeof obj.increment === "number") {
        targetObj[k] = (Number(targetObj[k]) || 0) + obj.increment;
        continue;
      }
      if ("decrement" in obj && typeof obj.decrement === "number") {
        targetObj[k] = (Number(targetObj[k]) || 0) - obj.decrement;
        continue;
      }
    }
    targetObj[k] = v;
  }
}

type UniqueFieldSpec = string | { field: string; caseInsensitive?: boolean };

interface UniqueConstraintSpec {
  name: string;
  fields: UniqueFieldSpec[];
  where?: (rec: MockRecord) => boolean;
}

const UNIQUE_CONSTRAINT_SPECS: Record<string, UniqueConstraintSpec[]> = {
  organization: [
    {
      name: "uq_organization_slug_active",
      fields: ["slug"],
      where: (r) => r.deletedAt == null,
    },
  ],
  user: [{ name: "user_email_key", fields: ["email"] }],
  organizationMember: [
    {
      name: "organization_member_organizationId_userId_key",
      fields: ["organizationId", "userId"],
    },
  ],
  organizationRolePermission: [
    {
      name: "organization_role_permission_organizationId_role_permission_key",
      fields: ["organizationId", "role", "permission"],
    },
  ],
  inviteLink: [{ name: "invite_link_token_key", fields: ["token"] }],
  trackingLink: [
    {
      name: "uq_tracking_link_token_active",
      fields: ["token"],
      where: (r) => r.deletedAt == null,
    },
  ],
  candidate: [
    {
      name: "uq_candidate_org_email_active",
      fields: ["organizationId", { field: "email", caseInsensitive: true }],
      where: (r) => r.deletedAt == null,
    },
  ],
  application: [
    {
      name: "uq_application_candidate_job_active",
      fields: ["candidateId", "jobId"],
      where: (r) => r.deletedAt == null,
    },
  ],
  emailTemplate: [
    {
      name: "uq_email_template_org_type_system",
      fields: ["organizationId", "type"],
      where: (r) => r.isSystem === true,
    },
  ],
  pipelineStage: [
    {
      name: "uq_pipeline_stage_default_job_category",
      fields: ["organizationId", "jobId", "category"],
      where: (r) => r.isDefault === true && r.jobId != null,
    },
  ],
  emailFlowConfig: [
    {
      name: "email_flow_config_organizationId_flowKey_key",
      fields: ["organizationId", "flowKey"],
    },
  ],
  emailSetting: [
    { name: "email_setting_organizationId_key", fields: ["organizationId"] },
  ],
  organizationWebhookSetting: [
    {
      name: "organization_webhook_setting_organizationId_eventType_provider_key",
      fields: ["organizationId", "eventType", "provider"],
    },
  ],
  storedFile: [{ name: "stored_file_objectKey_key", fields: ["objectKey"] }],
  organizationAiSetting: [
    {
      name: "organization_ai_setting_organizationId_key",
      fields: ["organizationId"],
    },
  ],
  organizationAiFeatureRoute: [
    {
      name: "organization_ai_feature_route_organizationId_feature_key",
      fields: ["organizationId", "feature"],
    },
  ],
  applicationAiEvaluation: [
    {
      name: "application_ai_evaluation_applicationId_key",
      fields: ["applicationId"],
    },
  ],
  userActionToken: [
    {
      name: "user_action_token_tokenHash_key",
      fields: ["tokenHash"],
    },
  ],
};

function createPrismaKnownRequestError(
  code: string,
  message: string,
  meta?: Record<string, unknown>,
): Error & { code: string; meta?: Record<string, unknown> } {
  const err = new Error(message) as Error & {
    code: string;
    meta?: Record<string, unknown>;
  };
  err.name = "PrismaClientKnownRequestError";
  err.code = code;
  if (meta) err.meta = meta;
  return err;
}

function normalizeDbNullValues(record: MockRecord): void {
  for (const [k, v] of Object.entries(record)) {
    if (
      v &&
      typeof v === "object" &&
      (v.constructor?.name === "DbNull" ||
        (v as Record<string | symbol, unknown>)[
          Symbol.for("prisma.objectEnumValue")
        ])
    ) {
      record[k] = null;
    }
  }
}

function normalizeUniqueFieldValue(
  value: unknown,
  caseInsensitive?: boolean,
): unknown {
  if (value === null || value === undefined) return null;
  if (caseInsensitive && typeof value === "string") {
    return value.toLowerCase();
  }
  if (value instanceof Date) return value.getTime();
  return value;
}

function findUniqueConstraintConflict(
  modelName: string | undefined,
  candidate: MockRecord,
  existingRows: MockRecord[],
  excludeRow?: unknown,
): string | null {
  if (candidate.id !== undefined && candidate.id !== null) {
    const pkConflict = existingRows.some(
      (row) => row !== excludeRow && row.id === candidate.id,
    );
    if (pkConflict) return "id";
  }
  if (!modelName) return null;
  const specs = UNIQUE_CONSTRAINT_SPECS[modelName];
  if (!specs) return null;
  for (const spec of specs) {
    if (spec.where && !spec.where(candidate)) continue;
    const vals = spec.fields.map((f) => {
      const fieldName = typeof f === "string" ? f : f.field;
      const ci = typeof f === "string" ? false : Boolean(f.caseInsensitive);
      return {
        fieldName,
        ci,
        val: normalizeUniqueFieldValue(candidate[fieldName], ci),
      };
    });
    if (vals.some((entry) => entry.val === null)) continue;
    const hit = existingRows.some((row) => {
      if (row === excludeRow) return false;
      if (spec.where && !spec.where(row)) return false;
      return vals.every(
        (entry) =>
          normalizeUniqueFieldValue(row[entry.fieldName], entry.ci) ===
          entry.val,
      );
    });
    if (hit) return spec.name;
  }
  return null;
}

function cloneMockValue<T>(value: T, seen = new WeakMap<object, unknown>()): T {
  if (value === null || typeof value !== "object") return value;
  try {
    return structuredClone(value);
  } catch {
    if (seen.has(value as object)) {
      return seen.get(value as object) as T;
    }
    if (value instanceof Date) return new Date(value.getTime()) as unknown as T;
    if (Array.isArray(value)) {
      const arr: unknown[] = [];
      seen.set(value as object, arr);
      for (const item of value) arr.push(cloneMockValue(item, seen));
      return arr as unknown as T;
    }
    if (value instanceof Map) {
      const m = new Map();
      seen.set(value as object, m);
      for (const [k, v] of value.entries()) {
        m.set(cloneMockValue(k, seen), cloneMockValue(v, seen));
      }
      return m as unknown as T;
    }
    if (value instanceof Set) {
      const s = new Set();
      seen.set(value as object, s);
      for (const v of value.values()) s.add(cloneMockValue(v, seen));
      return s as unknown as T;
    }
    const copy: Record<string, unknown> = {};
    seen.set(value as object, copy);
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      copy[k] = typeof v === "function" ? v : cloneMockValue(v, seen);
    }
    return copy as T;
  }
}

export function createMockTable<T = MockRecord>(
  initialItems: T[] = [],
  modelName?: string,
): MockTable<T> {
  const store = initialItems;
  const resolveModelName = () =>
    tableRelationMeta.get(table)?.modelName ?? modelName;

  const table: MockTable<T> = {
    store,
    select: vi.fn((...fields: string[]): QueryBuilder<T> => {
      return createQueryBuilder(store).select(...fields);
    }),
    where: vi.fn((predicate: PredicateFn<T>): QueryBuilder<T> => {
      return createQueryBuilder(store).where(predicate);
    }),
    create: vi.fn(
      async (data: Partial<T> | { data: Partial<T> }): Promise<T> => {
        const payload =
          data &&
          typeof data === "object" &&
          "data" in data &&
          (data as { data: Partial<T> }).data
            ? (data as { data: Partial<T> }).data
            : data;
        const record = { ...payload } as MockRecord;
        normalizeDbNullValues(record);
        const conflict = findUniqueConstraintConflict(
          resolveModelName(),
          record,
          store as MockRecord[],
        );
        if (conflict) {
          throw createPrismaKnownRequestError(
            "P2002",
            `Unique constraint failed on the constraint: \`${conflict}\``,
            { target: [conflict] },
          );
        }
        store.push(record as T);
        return { ...record } as T;
      },
    ),
    createMany: vi.fn(
      async (args?: {
        data: Array<Partial<T>>;
        skipDuplicates?: boolean;
      }): Promise<{ count: number }> => {
        const items = Array.isArray(args?.data) ? args.data : [];
        const skipDuplicates = Boolean(args?.skipDuplicates);
        const mName = resolveModelName();
        const pending: MockRecord[] = [];
        for (const item of items) {
          const record = { ...item } as MockRecord;
          normalizeDbNullValues(record);
          const conflict = findUniqueConstraintConflict(mName, record, [
            ...(store as MockRecord[]),
            ...pending,
          ]);
          if (conflict) {
            if (skipDuplicates) continue;
            throw createPrismaKnownRequestError(
              "P2002",
              `Unique constraint failed on the constraint: \`${conflict}\``,
              { target: [conflict] },
            );
          }
          pending.push(record);
        }
        for (const rec of pending) {
          store.push(rec as T);
        }
        return { count: pending.length };
      },
    ),
    upsert: vi.fn(
      async (args: {
        create: Partial<T>;
        update: Partial<T>;
        conflictOn?: Record<string, unknown>;
        where?: Record<string, unknown>;
      }): Promise<T> => {
        const conflictCriteria = args.conflictOn || args.where;
        let match: T | undefined;
        if (conflictCriteria) {
          match = store.find((item) =>
            Object.entries(conflictCriteria).every(([k, v]) => {
              const rec = item as MockRecord;
              if (
                rec[k] === undefined &&
                v &&
                typeof v === "object" &&
                !Array.isArray(v) &&
                !(v instanceof Date) &&
                isCompositeUniqueWhereKey(k, v as Record<string, unknown>)
              ) {
                return Object.entries(v as Record<string, unknown>).every(
                  ([ck, cv]) => rec[ck] === cv,
                );
              }
              return rec[k] === v;
            }),
          );
        }
        const mName = resolveModelName();
        if (match) {
          const draft = cloneMockValue(match);
          applyPrismaPatch(draft as object, args.update);
          const conflict = findUniqueConstraintConflict(
            mName,
            draft as MockRecord,
            store as MockRecord[],
            match,
          );
          if (conflict) {
            throw createPrismaKnownRequestError(
              "P2002",
              `Unique constraint failed on the constraint: \`${conflict}\``,
              { target: [conflict] },
            );
          }
          applyPrismaPatch(match as object, args.update);
          return { ...match };
        } else {
          const record = { ...args.create } as MockRecord;
          normalizeDbNullValues(record);
          const conflict = findUniqueConstraintConflict(
            mName,
            record,
            store as MockRecord[],
          );
          if (conflict) {
            throw createPrismaKnownRequestError(
              "P2002",
              `Unique constraint failed on the constraint: \`${conflict}\``,
              { target: [conflict] },
            );
          }
          store.push(record as T);
          return { ...record } as T;
        }
      },
    ),
    count: vi.fn(async (args?: { where?: unknown }): Promise<number> => {
      if (!args?.where) return store.length;
      const matchCtx = tableRelationMeta.get(table);
      return store.filter((item) =>
        matchPrismaWhere(item as MockRecord, args.where, matchCtx),
      ).length;
    }),
    groupBy: vi.fn(
      async (args: {
        by: string[];
        where?: unknown;
        _count?: boolean | Record<string, boolean>;
      }): Promise<Array<Record<string, unknown>>> => {
        const matchCtx = tableRelationMeta.get(table);
        const filtered = args.where
          ? store.filter((item) =>
              matchPrismaWhere(item as MockRecord, args.where, matchCtx),
            )
          : store;
        const groups = new Map<string, Record<string, unknown>>();
        for (const item of filtered) {
          const rec = item as MockRecord;
          const keyParts = args.by.map((field) => String(rec[field] ?? ""));
          const compositeKey = keyParts.join("\u0000");
          const existing = groups.get(compositeKey);
          if (existing) {
            const countObj = existing._count as Record<string, number>;
            countObj._all += 1;
          } else {
            const entry: Record<string, unknown> = {};
            for (const field of args.by) {
              entry[field] = rec[field];
            }
            entry._count = { _all: 1 };
            groups.set(compositeKey, entry);
          }
        }
        return Array.from(groups.values());
      },
    ),
    findMany: vi.fn(
      async (args?: {
        where?: unknown;
        select?: unknown;
        include?: unknown;
        skip?: number;
        take?: number;
        orderBy?: unknown;
      }): Promise<T[]> => {
        const matchCtx = tableRelationMeta.get(table);
        let filtered = store.filter((item) =>
          matchPrismaWhere(item as MockRecord, args?.where, matchCtx),
        );
        if (args?.orderBy) {
          type ScalarOrderSpec =
            string | { sort: string; nulls?: "first" | "last" };
          type NestedOrderSpec = Record<string, ScalarOrderSpec>;
          type OrderSpec = ScalarOrderSpec | NestedOrderSpec;

          const orderClauses: Array<[string, OrderSpec]> = Array.isArray(
            args.orderBy,
          )
            ? args.orderBy.flatMap((o: Record<string, OrderSpec>) =>
                Object.entries(o),
              )
            : Object.entries(args.orderBy as Record<string, OrderSpec>);

          const extractOrderTarget = (
            item: MockRecord,
            sortKey: string,
            rawSpec: OrderSpec,
          ): {
            val: unknown;
            sortDir: string;
            nullsOrder?: "first" | "last";
          } => {
            if (typeof rawSpec === "string") {
              return { val: item[sortKey], sortDir: rawSpec };
            }
            if (rawSpec && typeof rawSpec === "object" && "sort" in rawSpec) {
              const scalarSpec = rawSpec as {
                sort: string;
                nulls?: "first" | "last";
              };
              return {
                val: item[sortKey],
                sortDir: scalarSpec.sort ?? "asc",
                nullsOrder: scalarSpec.nulls,
              };
            }
            if (rawSpec && typeof rawSpec === "object") {
              const entries = Object.entries(rawSpec as NestedOrderSpec);
              if (entries.length > 0) {
                const [nestedKey, nestedSpec] = entries[0];
                const relVal = resolveFieldOrRelation(item, sortKey, matchCtx);
                if (nestedKey === "_count" && typeof nestedSpec === "string") {
                  return {
                    val: Array.isArray(relVal) ? relVal.length : 0,
                    sortDir: nestedSpec,
                  };
                }
                const relRecord =
                  relVal && typeof relVal === "object" && !Array.isArray(relVal)
                    ? (relVal as MockRecord)
                    : undefined;
                const val = relRecord ? relRecord[nestedKey] : undefined;
                if (typeof nestedSpec === "string") {
                  return { val, sortDir: nestedSpec };
                }
                return {
                  val,
                  sortDir: nestedSpec?.sort ?? "asc",
                  nullsOrder: nestedSpec?.nulls,
                };
              }
            }
            return { val: item[sortKey], sortDir: "asc" };
          };

          if (orderClauses.length > 0) {
            filtered.sort((a, b) => {
              for (const [sortKey, rawSpec] of orderClauses) {
                const aTarget = extractOrderTarget(
                  a as MockRecord,
                  sortKey,
                  rawSpec,
                );
                const bTarget = extractOrderTarget(
                  b as MockRecord,
                  sortKey,
                  rawSpec,
                );
                const { sortDir, nullsOrder } = aTarget;
                const va = aTarget.val;
                const vb = bTarget.val;
                const aIsNull = va === null || va === undefined;
                const bIsNull = vb === null || vb === undefined;
                if (nullsOrder && (aIsNull || bIsNull)) {
                  if (aIsNull && bIsNull) continue;
                  if (nullsOrder === "first") return aIsNull ? -1 : 1;
                  return aIsNull ? 1 : -1;
                }
                let cmp = 0;
                if (typeof va === "number" && typeof vb === "number") {
                  cmp = va - vb;
                } else if (va instanceof Date && vb instanceof Date) {
                  cmp = va.getTime() - vb.getTime();
                } else {
                  const sa = String(va ?? "");
                  const sb = String(vb ?? "");
                  cmp = sa < sb ? -1 : sa > sb ? 1 : 0;
                }
                if (cmp !== 0) return sortDir === "desc" ? -cmp : cmp;
              }
              return 0;
            });
          }
        }
        if (args?.skip && args.skip > 0) filtered = filtered.slice(args.skip);
        if (args?.take !== undefined && args.take >= 0)
          filtered = filtered.slice(0, args.take);
        return filtered.map((item) => projectPrismaSelect(item, args?.select));
      },
    ),
    findFirst: vi.fn(
      async (args?: {
        where?: unknown;
        select?: unknown;
        include?: unknown;
        orderBy?: unknown;
      }): Promise<T | null> => {
        const results = await table.findMany({ ...args, take: 1 });
        return results[0] || null;
      },
    ),
    findUnique: vi.fn(
      async (args?: {
        where?: unknown;
        select?: unknown;
        include?: unknown;
      }): Promise<T | null> => {
        return table.findFirst(args);
      },
    ),
    update: vi.fn(
      async (
        args:
          Partial<T> | { where?: unknown; data: Partial<T>; select?: unknown },
      ): Promise<T> => {
        const matchCtx = tableRelationMeta.get(table);
        const isWrapped =
          args && typeof args === "object" && "data" in args && "where" in args;
        const where = isWrapped
          ? (args as { where?: unknown }).where
          : undefined;
        const data = isWrapped
          ? (args as { data: Partial<T> }).data
          : (args as Partial<T>);
        const select = isWrapped
          ? (args as { select?: unknown }).select
          : undefined;
        const target = where
          ? store.find((item) =>
              matchPrismaWhere(item as MockRecord, where, matchCtx),
            )
          : store[0];
        if (target) {
          const draft = cloneMockValue(target);
          applyPrismaPatch(draft as object, data);
          const conflict = findUniqueConstraintConflict(
            resolveModelName(),
            draft as MockRecord,
            store as MockRecord[],
            target,
          );
          if (conflict) {
            throw createPrismaKnownRequestError(
              "P2002",
              `Unique constraint failed on the constraint: \`${conflict}\``,
              { target: [conflict] },
            );
          }
          applyPrismaPatch(target as object, data);
          return projectPrismaSelect(target, select);
        }
        if (where !== undefined) {
          throw createPrismaKnownRequestError(
            "P2025",
            "An operation failed because it depends on one or more records that were required but not found.",
            { cause: "Record to update not found." },
          );
        }
        return { ...data } as T;
      },
    ),
    updateMany: vi.fn(
      async (args?: {
        where?: unknown;
        data: Partial<T>;
      }): Promise<{ count: number }> => {
        const matchCtx = tableRelationMeta.get(table);
        const matched: Array<{ index: number; draft: MockRecord }> = [];
        for (let i = 0; i < store.length; i++) {
          const item = store[i] as MockRecord;
          if (matchPrismaWhere(item, args?.where, matchCtx)) {
            const draft = cloneMockValue(item);
            applyPrismaPatch(draft as object, args?.data);
            matched.push({ index: i, draft });
          }
        }
        if (matched.length === 0) {
          return { count: 0 };
        }
        const modelName = resolveModelName();
        const stagedTable = store.map((row) => row as MockRecord);
        for (const { index, draft } of matched) {
          stagedTable[index] = draft;
        }
        for (const { index, draft } of matched) {
          const conflict = findUniqueConstraintConflict(
            modelName,
            draft,
            stagedTable,
            stagedTable[index],
          );
          if (conflict) {
            throw createPrismaKnownRequestError(
              "P2002",
              `Unique constraint failed on the constraint: \`${conflict}\``,
              { target: [conflict] },
            );
          }
        }
        for (const { index } of matched) {
          applyPrismaPatch(store[index] as object, args?.data);
        }
        return { count: matched.length };
      },
    ),
    updateManyAndReturn: vi.fn(
      async (args?: {
        where?: unknown;
        data: Partial<T>;
        select?: unknown;
        include?: unknown;
      }): Promise<T[]> => {
        const matchCtx = tableRelationMeta.get(table);
        const matched: Array<{ index: number; draft: MockRecord }> = [];
        for (let i = 0; i < store.length; i++) {
          const item = store[i] as MockRecord;
          if (matchPrismaWhere(item, args?.where, matchCtx)) {
            const draft = cloneMockValue(item);
            applyPrismaPatch(draft as object, args?.data);
            matched.push({ index: i, draft });
          }
        }
        if (matched.length === 0) {
          return [];
        }
        const modelName = resolveModelName();
        const stagedTable = store.map((row) => row as MockRecord);
        for (const { index, draft } of matched) {
          stagedTable[index] = draft;
        }
        for (const { index, draft } of matched) {
          const conflict = findUniqueConstraintConflict(
            modelName,
            draft,
            stagedTable,
            stagedTable[index],
          );
          if (conflict) {
            throw createPrismaKnownRequestError(
              "P2002",
              `Unique constraint failed on the constraint: \`${conflict}\``,
              { target: [conflict] },
            );
          }
        }
        for (const { index } of matched) {
          applyPrismaPatch(store[index] as object, args?.data);
        }
        return matched.map(({ index }) =>
          projectPrismaSelect(store[index], args?.select),
        );
      },
    ),
    delete: vi.fn(async (args: { where: unknown }): Promise<T> => {
      const matchCtx = tableRelationMeta.get(table);
      const idx = store.findIndex((item) =>
        matchPrismaWhere(item as MockRecord, args.where, matchCtx),
      );
      if (idx !== -1) {
        const [removed] = store.splice(idx, 1);
        return removed;
      }
      throw createPrismaKnownRequestError(
        "P2025",
        "An operation failed because it depends on one or more records that were required but not found.",
        { cause: "Record to delete not found." },
      );
    }),
    deleteMany: vi.fn(
      async (args?: { where?: unknown }): Promise<{ count: number }> => {
        const matchCtx = tableRelationMeta.get(table);
        let count = 0;
        for (let i = store.length - 1; i >= 0; i--) {
          if (matchPrismaWhere(store[i] as MockRecord, args?.where, matchCtx)) {
            store.splice(i, 1);
            count++;
          }
        }
        return { count };
      },
    ),
  };

  return table;
}

export interface MockPrismaOptions {
  /**
   * Enable `$queryRaw` and `$queryRawUnsafe` vi.fn stubs returning `[]`.
   * Off by default so services checking `typeof tx.$queryRaw === "function"` use
   * their Prisma ORM fallback paths against the in-memory mock tables.
   */
  rawSql?: boolean;
}

export function createMockPrismaService(
  tableMap: Record<string, unknown> = {},
  options: MockPrismaOptions = {},
): PrismaService & {
  db: { orm: { public: Record<string, MockTable<object>> } };
  client: { orm: { public: Record<string, MockTable<object>> } };
  [key: string]: unknown;
} {
  const dynamicTables: Record<string, MockTable<object>> = {};

  const getRegisteredTable = (prop: string): MockTable<object> | undefined => {
    const lower = prop.charAt(0).toLowerCase() + prop.slice(1);
    const upper = prop.charAt(0).toUpperCase() + prop.slice(1);
    const raw = tableMap[lower] || tableMap[upper];
    if (raw) {
      if (Array.isArray(raw)) {
        if (!dynamicTables[lower]) {
          dynamicTables[lower] = createMockTable(raw, lower);
        }
        return dynamicTables[lower];
      }
      return raw as MockTable<object>;
    }
    return dynamicTables[lower];
  };

  const resolveRelation: RelationResolver = (modelName, item, relKey) => {
    const spec = MODEL_RELATION_SPECS[modelName]?.[relKey];
    if (!spec) return undefined;
    const tbl = getRegisteredTable(spec.table);
    const refField = spec.ref ?? "id";
    if (spec.kind === "many") {
      return tbl
        ? tbl.store.filter((r) => (r as MockRecord)[spec.fk] === item[refField])
        : undefined;
    }
    if (!tbl) return undefined;
    if (tbl.store.length === 0) return null;
    const fkVal = item[spec.fk];
    if (fkVal === null || fkVal === undefined) return null;
    return tbl.store.find((r) => (r as MockRecord)[refField] === fkVal) ?? null;
  };

  const getTable = (prop: string): MockTable<object> => {
    const lower = prop.charAt(0).toLowerCase() + prop.slice(1);
    const existing = getRegisteredTable(lower);
    if (existing) {
      if (!tableRelationMeta.has(existing)) {
        tableRelationMeta.set(existing, { modelName: lower, resolveRelation });
      }
      return existing;
    }
    const created = createMockTable([], lower);
    tableRelationMeta.set(created, { modelName: lower, resolveRelation });
    dynamicTables[lower] = created;
    return created;
  };

  for (const key of Object.keys(tableMap)) {
    getTable(key);
  }

  const ormProxy = new Proxy(
    {},
    {
      get: (_, modelName: string) => getTable(modelName),
    },
  );

  const dbProxy = {
    orm: {
      public: ormProxy,
    },
  };

  const txAls = new AsyncLocalStorage<unknown>();
  const rlsModeAls = new AsyncLocalStorage<"tenant" | "bypass">();
  const txTenantAls = new AsyncLocalStorage<{
    tenantOrgId: string | null;
    bypassRls: boolean;
  }>();
  const tenantContextAls = new AsyncLocalStorage<{
    tenantOrgId: string | null;
    bypassRls: boolean;
  }>();

  const proxyTarget: Record<string, unknown> = {
    db: dbProxy,
    client: dbProxy,
    orm: dbProxy.orm,
  };

  const proxyInstance = new Proxy(proxyTarget, {
    get: (target, prop: string) => {
      if (prop in target) return Reflect.get(target, prop, target);
      return getTable(prop);
    },
  });

  Object.defineProperty(proxyTarget, "tx", {
    configurable: true,
    enumerable: true,
    get: () => txAls.getStore() ?? proxyInstance,
  });

  const snapshotStores = () => {
    const snapshots = new Map<object[], object[]>();
    const capture = (tbl: unknown) => {
      if (
        tbl &&
        typeof tbl === "object" &&
        "store" in tbl &&
        Array.isArray((tbl as { store?: unknown }).store)
      ) {
        const store = (tbl as { store: object[] }).store;
        if (!snapshots.has(store)) {
          snapshots.set(
            store,
            store.map((row) => cloneMockValue(row)),
          );
        }
      }
    };
    for (const [k, v] of Object.entries(tableMap)) {
      if (Array.isArray(v)) getTable(k);
      else capture(v);
    }
    Object.values(dynamicTables).forEach(capture);
    return snapshots;
  };

  const restoreStores = (snapshots: Map<object[], object[]>) => {
    for (const [store, copy] of snapshots.entries()) {
      store.splice(0, store.length, ...copy);
    }
    for (const key of Object.keys(dynamicTables)) {
      const store = dynamicTables[key].store as object[];
      if (!snapshots.has(store)) {
        store.splice(0, store.length);
      }
    }
  };

  const runWithStoreRollback = async (fn: unknown): Promise<unknown> => {
    const existing = txAls.getStore();
    if (existing && typeof fn === "function") {
      return await (fn as (client: unknown) => unknown)(existing);
    }
    const snapshots = snapshotStores();
    try {
      if (typeof fn === "function") {
        return await txAls.run(proxyInstance, () =>
          (fn as (client: unknown) => unknown)(proxyInstance),
        );
      }
      if (Array.isArray(fn)) return await Promise.all(fn);
      return fn;
    } catch (err) {
      restoreStores(snapshots);
      throw err;
    }
  };

  const txSpy = vi.fn(runWithStoreRollback);

  const withTenantRls = vi.fn(
    async <T>(
      tenantOrgId: string,
      fn: (tx: PrismaService) => Promise<T>,
    ): Promise<T> => {
      if (!tenantOrgId) {
        throw new Error("withTenantRls requires a non-empty tenantOrgId.");
      }
      if (txAls.getStore()) {
        const rlsMode = rlsModeAls.getStore();
        const txTenant = txTenantAls.getStore();
        if (rlsMode === "bypass" || txTenant?.bypassRls) {
          throw new Error(
            "Cannot enter tenant RLS context inside an active system RLS bypass transaction.",
          );
        }
        if (txTenant?.tenantOrgId && txTenant.tenantOrgId !== tenantOrgId) {
          throw new Error(
            "Cannot switch tenant RLS context inside an active tenant transaction.",
          );
        }
      }
      return (await runWithStoreRollback((txClient: unknown) =>
        rlsModeAls.run("tenant", () =>
          txTenantAls.run({ tenantOrgId, bypassRls: false }, () =>
            tenantContextAls.run({ tenantOrgId, bypassRls: false }, () =>
              fn(txClient as PrismaService),
            ),
          ),
        ),
      )) as T;
    },
  );

  const withSystemRlsBypass = vi.fn(
    async <T>(fn: (tx: PrismaService) => Promise<T>): Promise<T> => {
      if (txAls.getStore()) {
        const rlsMode = rlsModeAls.getStore();
        const txTenant = txTenantAls.getStore();
        if (
          rlsMode === "tenant" ||
          (txTenant && !txTenant.bypassRls && txTenant.tenantOrgId)
        ) {
          throw new Error(
            "Cannot enable system RLS bypass inside an active tenant-restricted transaction.",
          );
        }
      }
      return (await runWithStoreRollback((txClient: unknown) =>
        rlsModeAls.run("bypass", () =>
          txTenantAls.run({ tenantOrgId: null, bypassRls: true }, () =>
            tenantContextAls.run({ tenantOrgId: null, bypassRls: true }, () =>
              fn(txClient as PrismaService),
            ),
          ),
        ),
      )) as T;
    },
  );

  proxyTarget.$transaction = txSpy;
  proxyTarget.transaction = txSpy;
  proxyTarget.executeTx = txSpy;
  proxyTarget.withTenantRls = withTenantRls;
  proxyTarget.withSystemRlsBypass = withSystemRlsBypass;
  proxyTarget.runWithTenantContext = <T>(
    tenantOrgId: string | null | undefined,
    fn: () => T,
    optionsArg?: { bypassRls?: boolean },
  ): T =>
    tenantContextAls.run(
      {
        tenantOrgId: tenantOrgId ?? null,
        bypassRls: optionsArg?.bypassRls ?? false,
      },
      fn,
    );
  proxyTarget.getCurrentTenantContext = () => tenantContextAls.getStore();
  proxyTarget.$queryRaw = options.rawSql ? vi.fn(async () => []) : undefined;
  proxyTarget.$queryRawUnsafe = options.rawSql
    ? vi.fn(async () => [])
    : undefined;
  proxyTarget.$executeRaw = vi.fn(async () => 0);
  proxyTarget.$executeRawUnsafe = vi.fn(async () => 0);

  return proxyInstance as unknown as PrismaService & {
    db: { orm: { public: Record<string, MockTable<object>> } };
    client: { orm: { public: Record<string, MockTable<object>> } };
    [key: string]: unknown;
  };
}
