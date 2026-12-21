import { Inject, Injectable, Optional } from "@nestjs/common";
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  Role,
  SourcingChannel,
  emailSchema,
  hasOverlengthImportRowField,
  hasPermission,
  normalizeCandidatePhone,
  normalizeImportDate,
  normalizeImportGender,
  normalizeImportSourceChannel,
  normalizeNameInput,
  parseCandidatePhone,
  splitFullNameByOrder,
  type CandidateImportCommitInput,
  type CandidateImportCommitResponse,
  type CandidateImportCommitRowResult,
  type CandidateImportErrorCode,
  type CandidateImportPreviewInput,
  type CandidateImportPreviewResponse,
  type CandidateImportPreviewRowResult,
  type Gender,
  type ImportCandidateRowInput,
  type Permission,
} from "@haihire/shared";
import { PermissionResolverService } from "../../auth/permission-resolver.service";
import {
  AppBadRequestException,
  AppForbiddenException,
  AppNotFoundException,
} from "../../common/app-exception";
import { resolveOrgNameDisplayOrder } from "../../common/candidate-name.util";
import { toInstant } from "../../common/date.util";
import { isPrismaUniqueConstraintError } from "../../common/prisma-error.util";
import { EventsService } from "../../events/events.service";
import { OrganizationsAuditLogService } from "../../organizations/services/organizations-audit-log.service";
import { PrismaService, runInTransaction } from "../../prisma/prisma.service";

export interface ImportActorUser {
  id?: string;
  name?: string;
  email?: string;
  role?: string;
  isOwner?: boolean;
  organizationId?: string | null;
  organization?: {
    id?: string;
    ownerId?: string | null;
  };
}

interface NormalizedImportRow {
  rowNumber: number;
  firstName: string;
  lastName: string;
  displayName: string | null;
  email: string;
  phone: string | null;
  normalizedPhone: string | null;
  gender: Gender | null;
  dateOfBirthIso: string | null;
  notes: string | null;
  sourceChannel: SourcingChannel | null;
  errorCode: CandidateImportErrorCode | null;
}

function toUtcNoonDate(isoDay: string | null): Date | null {
  if (!isoDay) return null;
  return new Date(`${isoDay}T12:00:00.000Z`);
}

function normalizeRow(
  row: ImportCandidateRowInput,
  nameOrder: "FIRST_LAST" | "LAST_FIRST",
): NormalizedImportRow {
  const email = (row.email || "").trim().toLowerCase();
  let firstName = normalizeNameInput(row.firstName);
  let lastName = normalizeNameInput(row.lastName);

  if ((!firstName || !lastName) && row.fullName) {
    const split = splitFullNameByOrder(row.fullName, nameOrder);
    if (!firstName) firstName = split.firstName;
    if (!lastName) lastName = split.lastName;
  }

  const displayName = normalizeNameInput(row.displayName) || null;
  const phoneResult = parseCandidatePhone(row.phone);
  const phone = phoneResult.value;
  const normalizedPhone = normalizeCandidatePhone(phone);

  const rawGender = row.gender?.trim() || "";
  const parsedGender = rawGender ? normalizeImportGender(rawGender) : null;
  const hasInvalidGender = Boolean(rawGender && !parsedGender);

  const rawDob = row.dateOfBirth?.trim() || "";
  const dobResult = normalizeImportDate(rawDob);

  const notes = row.notes?.trim() || null;
  const sourceChannel = normalizeImportSourceChannel(row.sourceChannel);

  let errorCode: CandidateImportErrorCode | null = null;
  if (hasOverlengthImportRowField(row)) {
    errorCode = "FIELD_TOO_LONG";
  } else if (!email) {
    errorCode = "MISSING_EMAIL";
  } else if (!emailSchema.safeParse(email).success) {
    errorCode = "INVALID_EMAIL";
  } else if (!firstName || !lastName) {
    errorCode = "MISSING_NAME";
  } else if (hasInvalidGender) {
    errorCode = "INVALID_GENDER";
  } else if (dobResult.invalid) {
    errorCode = "INVALID_DATE_OF_BIRTH";
  } else if (phoneResult.invalid) {
    errorCode = "INVALID_PHONE";
  }

  return {
    rowNumber: row.rowNumber,
    firstName,
    lastName,
    displayName,
    email,
    phone,
    normalizedPhone,
    gender: parsedGender,
    dateOfBirthIso: dobResult.value,
    notes,
    sourceChannel,
    errorCode,
  };
}

@Injectable()
export class CandidatesImportService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissionResolver?: PermissionResolverService,
  ) {}

  private requireOrgId(tenantOrgId?: string | null): string {
    if (!tenantOrgId) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.CANDIDATE_ORG_REQUIRED,
        "Organization ID is required.",
      );
    }
    return tenantOrgId;
  }

  private isActorOwner(user?: ImportActorUser | null): boolean {
    if (!user) return false;
    return Boolean(
      user.isOwner ||
      ((!user.organization?.id ||
        user.organization.id === user.organizationId) &&
        user.organization?.ownerId &&
        user.organization.ownerId === user.id),
    );
  }

  private async hasActorPermission(
    orgId: string,
    permission: Permission,
    user?: ImportActorUser | null,
  ): Promise<boolean> {
    if (this.isActorOwner(user)) {
      return true;
    }
    const role = (user?.role || "") as Role;
    return this.permissionResolver
      ? this.permissionResolver.resolvePermission(orgId, role, permission)
      : hasPermission(role, permission);
  }

  private async assertJobImportAccess(
    orgId: string,
    jobId: string,
    user?: ImportActorUser | null,
  ): Promise<{ id: string; title: string }> {
    const allowed = await this.hasActorPermission(
      orgId,
      "application:create",
      user,
    );
    if (!allowed) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
        "Permission 'application:create' is required to add imported candidates to a job.",
      );
    }

    const job = await this.prisma.job.findFirst({
      where: { id: jobId, organizationId: orgId, deletedAt: null },
      select: { id: true, title: true },
    });

    if (!job) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.JOB_NOT_FOUND,
        `Job with ID ${jobId} not found`,
      );
    }

    return job;
  }

  private async assertCandidateViewAccess(
    orgId: string,
    user?: ImportActorUser | null,
  ): Promise<void> {
    const canView = await this.hasActorPermission(
      orgId,
      "candidate:view",
      user,
    );
    if (!canView) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
        "Permission 'candidate:view' is required to import candidates.",
      );
    }
  }

  private async findCandidatesByNormalizedPhones(
    orgId: string,
    normalizedPhones: string[],
  ): Promise<Array<{ id: string; email: string; phone: string | null }>> {
    if (normalizedPhones.length === 0) {
      return [];
    }

    const rawClient = this.prisma as unknown as {
      $queryRaw?: <T>(query: Prisma.Sql) => Promise<T>;
    };
    if (typeof rawClient.$queryRaw === "function") {
      return rawClient.$queryRaw<
        Array<{ id: string; email: string; phone: string | null }>
      >(Prisma.sql`
        SELECT c."id", c."email", c."phone"
        FROM "candidate" c
        WHERE c."organizationId" = ${orgId}
          AND c."deletedAt" IS NULL
          AND c."phone" IS NOT NULL
          AND (
            CASE
              WHEN REGEXP_REPLACE(c."phone", '[^0-9]', '', 'g') LIKE '84%'
                AND LENGTH(REGEXP_REPLACE(c."phone", '[^0-9]', '', 'g')) IN (10, 11)
              THEN '0' || SUBSTRING(REGEXP_REPLACE(c."phone", '[^0-9]', '', 'g') FROM 3)
              ELSE REGEXP_REPLACE(c."phone", '[^0-9]', '', 'g')
            END
          ) = ANY(${normalizedPhones}::text[])
      `);
    }

    const phoneSet = new Set(normalizedPhones);
    const candidates = await this.prisma.candidate.findMany({
      where: {
        organizationId: orgId,
        deletedAt: null,
        phone: { not: null },
      },
      select: {
        id: true,
        email: true,
        phone: true,
      },
      take: 500,
    });
    return candidates.filter((cand) => {
      const normalized = normalizeCandidatePhone(cand.phone);
      return Boolean(normalized && phoneSet.has(normalized));
    });
  }

  private async tryCreateApplication(params: {
    orgId: string;
    candidateId: string;
    jobId: string;
    jobTitle?: string | null;
    appliedStageId: string | null;
    orderIndex: number;
    sourceChannel: SourcingChannel | null;
    appliedCandidateIds: Set<string>;
    actorId: string | null;
    actorName: string;
    actorRole: string;
    importBatchId: string;
    importSource: "CSV" | "XLSX";
    fileName: string | null;
  }): Promise<{ created: boolean; failed: boolean }> {
    try {
      const applicationId = crypto.randomUUID();
      await runInTransaction(this.prisma, async (tx) => {
        await tx.application.create({
          data: {
            id: applicationId,
            organizationId: params.orgId,
            candidateId: params.candidateId,
            jobId: params.jobId,
            stage: "APPLIED",
            ...(params.appliedStageId
              ? { stageId: params.appliedStageId }
              : {}),
            orderIndex: params.orderIndex,
            sourceChannel: params.sourceChannel || SourcingChannel.OTHER,
            sourceDetails: "CSV Import",
            updatedAt: toInstant(),
          },
        });
        if (typeof tx.activityLog?.create === "function") {
          await tx.activityLog.create({
            data: {
              id: crypto.randomUUID(),
              organizationId: params.orgId,
              candidateId: params.candidateId,
              applicationId,
              type: "APPLIED",
              title: "Application Created (Import)",
              description: params.jobTitle
                ? `Imported application for ${params.jobTitle}.`
                : "Imported application from file.",
              actorId: params.actorId,
              actorName: params.actorName,
              actorRole: params.actorRole,
              metadata: {
                source: "CSV_IMPORT",
                importSource: params.importSource,
                fileName: params.fileName,
                importBatchId: params.importBatchId,
                jobId: params.jobId,
                jobTitle: params.jobTitle ?? "",
                sourceChannel: params.sourceChannel || SourcingChannel.OTHER,
              },
              updatedAt: toInstant(),
            },
          });
        }
      });
      params.appliedCandidateIds.add(params.candidateId);
      return { created: true, failed: false };
    } catch (err: unknown) {
      if (isPrismaUniqueConstraintError(err)) {
        params.appliedCandidateIds.add(params.candidateId);
        return { created: false, failed: false };
      }
      return { created: false, failed: true };
    }
  }

  async previewImport(
    tenantOrgId: string | null | undefined,
    dto: CandidateImportPreviewInput,
    user?: ImportActorUser | null,
  ): Promise<CandidateImportPreviewResponse> {
    const orgId = this.requireOrgId(tenantOrgId);

    await this.assertCandidateViewAccess(orgId, user);

    if (dto.jobId) {
      await this.assertJobImportAccess(orgId, dto.jobId, user);
    }

    const nameOrder = await resolveOrgNameDisplayOrder(this.prisma, orgId);
    const normalizedRows = dto.rows.map((row) => normalizeRow(row, nameOrder));

    const validEmails = Array.from(
      new Set(
        normalizedRows
          .filter((r) => !r.errorCode && r.email)
          .map((r) => r.email),
      ),
    );
    const validNormalizedPhones = Array.from(
      new Set(
        normalizedRows
          .filter((r) => !r.errorCode && r.normalizedPhone)
          .map((r) => r.normalizedPhone as string),
      ),
    );

    const [emailMatches, phoneMatches] = await Promise.all([
      validEmails.length > 0
        ? this.prisma.candidate.findMany({
            where: {
              organizationId: orgId,
              deletedAt: null,
              email: { in: validEmails },
            },
            select: {
              id: true,
              email: true,
              phone: true,
            },
          })
        : Promise.resolve([]),
      this.findCandidatesByNormalizedPhones(orgId, validNormalizedPhones),
    ]);

    const existingById = new Map<
      string,
      { id: string; email: string; phone: string | null }
    >();
    for (const cand of [...emailMatches, ...phoneMatches]) {
      existingById.set(cand.id, cand);
    }

    const existingByEmail = new Map<
      string,
      { id: string; email: string; phone: string | null }
    >();
    const existingByNormalizedPhone = new Map<
      string,
      Array<{ id: string; email: string }>
    >();

    for (const cand of existingById.values()) {
      const lowerEmail = cand.email.trim().toLowerCase();
      if (validEmails.includes(lowerEmail)) {
        existingByEmail.set(lowerEmail, cand);
      }
      const normPhone = normalizeCandidatePhone(cand.phone);
      if (normPhone) {
        const list = existingByNormalizedPhone.get(normPhone) ?? [];
        list.push({ id: cand.id, email: lowerEmail });
        existingByNormalizedPhone.set(normPhone, list);
      }
    }

    const appliedCandidateIds = new Set<string>();
    if (dto.jobId && emailMatches.length > 0) {
      const emailMatchedIds = emailMatches.map((c) => c.id);
      const apps = await this.prisma.application.findMany({
        where: {
          organizationId: orgId,
          jobId: dto.jobId,
          deletedAt: null,
          candidateId: { in: emailMatchedIds },
        },
        select: { candidateId: true },
      });
      for (const app of apps) {
        appliedCandidateIds.add(app.candidateId);
      }
    }

    const seenEmailsInBatch = new Set<string>();
    let ready = 0;
    let duplicateExisting = 0;
    let duplicateInFile = 0;
    let errors = 0;
    let phoneWarnings = 0;

    const results: CandidateImportPreviewRowResult[] = normalizedRows.map(
      (row) => {
        if (row.errorCode) {
          errors++;
          return {
            rowNumber: row.rowNumber,
            firstName: row.firstName,
            lastName: row.lastName,
            displayName: row.displayName,
            email: row.email,
            phone: row.phone,
            gender: row.gender,
            dateOfBirth: row.dateOfBirthIso,
            status: "ERROR",
            errorCode: row.errorCode,
            existingCandidateId: null,
            alreadyAppliedToJob: false,
            phoneWarning: false,
          };
        }

        if (seenEmailsInBatch.has(row.email)) {
          duplicateInFile++;
          return {
            rowNumber: row.rowNumber,
            firstName: row.firstName,
            lastName: row.lastName,
            displayName: row.displayName,
            email: row.email,
            phone: row.phone,
            gender: row.gender,
            dateOfBirth: row.dateOfBirthIso,
            status: "DUPLICATE_IN_FILE",
            errorCode: "DUPLICATE_IN_FILE",
            existingCandidateId: null,
            alreadyAppliedToJob: false,
            phoneWarning: false,
          };
        }
        seenEmailsInBatch.add(row.email);

        const existing = existingByEmail.get(row.email);
        const phoneMatches = row.normalizedPhone
          ? (existingByNormalizedPhone.get(row.normalizedPhone) ?? [])
          : [];
        const phoneWarning = phoneMatches.some((m) => m.email !== row.email);
        if (phoneWarning) {
          phoneWarnings++;
        }

        if (existing) {
          duplicateExisting++;
          return {
            rowNumber: row.rowNumber,
            firstName: row.firstName,
            lastName: row.lastName,
            displayName: row.displayName,
            email: row.email,
            phone: row.phone,
            gender: row.gender,
            dateOfBirth: row.dateOfBirthIso,
            status: "DUPLICATE_EXISTING",
            errorCode: null,
            existingCandidateId: existing.id,
            alreadyAppliedToJob: appliedCandidateIds.has(existing.id),
            phoneWarning,
          };
        }

        ready++;
        return {
          rowNumber: row.rowNumber,
          firstName: row.firstName,
          lastName: row.lastName,
          displayName: row.displayName,
          email: row.email,
          phone: row.phone,
          gender: row.gender,
          dateOfBirth: row.dateOfBirthIso,
          status: "READY",
          errorCode: null,
          existingCandidateId: null,
          alreadyAppliedToJob: false,
          phoneWarning,
        };
      },
    );

    return {
      summary: {
        total: normalizedRows.length,
        ready,
        duplicateExisting,
        duplicateInFile,
        errors,
        phoneWarnings,
      },
      rows: results,
    };
  }

  async commitImport(
    tenantOrgId: string | null | undefined,
    dto: CandidateImportCommitInput,
    user?: ImportActorUser | null,
  ): Promise<CandidateImportCommitResponse> {
    const orgId = this.requireOrgId(tenantOrgId);

    await this.assertCandidateViewAccess(orgId, user);

    if (dto.duplicateStrategy === "UPDATE") {
      const canUpdate = await this.hasActorPermission(
        orgId,
        "candidate:update",
        user,
      );
      if (!canUpdate) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
          "Permission 'candidate:update' is required to update existing candidates during import.",
        );
      }
    }

    const jobInfo = dto.jobId
      ? await this.assertJobImportAccess(orgId, dto.jobId, user)
      : null;

    const nameOrder = await resolveOrgNameDisplayOrder(this.prisma, orgId);
    const normalizedRows = dto.rows.map((row) => normalizeRow(row, nameOrder));

    const validEmails = Array.from(
      new Set(
        normalizedRows
          .filter((r) => !r.errorCode && r.email)
          .map((r) => r.email),
      ),
    );

    const existingCandidates =
      validEmails.length > 0
        ? await this.prisma.candidate.findMany({
            where: {
              organizationId: orgId,
              deletedAt: null,
              email: { in: validEmails },
            },
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              displayName: true,
              phone: true,
              gender: true,
              dateOfBirth: true,
            },
          })
        : [];

    const existingByEmail = new Map<
      string,
      {
        id: string;
        firstName?: string | null;
        lastName?: string | null;
        displayName?: string | null;
        phone?: string | null;
        gender?: string | null;
        dateOfBirth?: Date | string | null;
      }
    >();
    for (const cand of existingCandidates) {
      existingByEmail.set(cand.email.trim().toLowerCase(), {
        id: cand.id,
        firstName: cand.firstName,
        lastName: cand.lastName,
        displayName: cand.displayName,
        phone: cand.phone,
        gender: cand.gender,
        dateOfBirth: cand.dateOfBirth,
      });
    }

    const appliedCandidateIds = new Set<string>();
    let appliedStageId: string | null = null;
    let nextOrderIndex = 0;

    if (dto.jobId) {
      const [appliedStage, existingApps, orderAgg] = await Promise.all([
        typeof (
          this.prisma as unknown as {
            pipelineStage?: {
              findFirst?: (args: unknown) => Promise<{ id: string } | null>;
            };
          }
        ).pipelineStage?.findFirst === "function"
          ? this.prisma.pipelineStage.findFirst({
              where: {
                organizationId: orgId,
                jobId: dto.jobId,
                category: "APPLIED",
              },
              select: { id: true },
            })
          : Promise.resolve(null),
        existingCandidates.length > 0
          ? this.prisma.application.findMany({
              where: {
                organizationId: orgId,
                jobId: dto.jobId,
                deletedAt: null,
                candidateId: { in: existingCandidates.map((c) => c.id) },
              },
              select: { candidateId: true },
            })
          : Promise.resolve([]),
        typeof this.prisma.application.aggregate === "function"
          ? this.prisma.application.aggregate({
              where: {
                organizationId: orgId,
                jobId: dto.jobId,
                deletedAt: null,
              },
              _max: { orderIndex: true },
            })
          : Promise.resolve({ _max: { orderIndex: -1 } }),
      ]);

      appliedStageId = appliedStage?.id ?? null;
      for (const app of existingApps) {
        appliedCandidateIds.add(app.candidateId);
      }
      nextOrderIndex = (orderAgg?._max?.orderIndex ?? -1) + 1;
    }

    const rowResults: CandidateImportCommitRowResult[] = [];
    let created = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    let applicationsCreated = 0;

    const seenInChunk = new Set<string>();
    const authorId = user?.id || orgId;
    const actorId = user?.id ?? null;
    const authorName = user?.name || user?.email || "Recruiter";
    const authorRole = user?.role || "RECRUITER";
    const importBatchId = crypto.randomUUID();
    const importSource: "CSV" | "XLSX" = dto.importSource || "CSV";
    const fileName = dto.fileName?.trim() || null;

    for (const row of normalizedRows) {
      if (row.errorCode) {
        failed++;
        rowResults.push({
          rowNumber: row.rowNumber,
          email: row.email,
          outcome: "FAILED",
          errorCode: row.errorCode,
          candidateId: null,
          applicationCreated: false,
        });
        continue;
      }

      if (seenInChunk.has(row.email)) {
        skipped++;
        rowResults.push({
          rowNumber: row.rowNumber,
          email: row.email,
          outcome: "SKIPPED",
          errorCode: "DUPLICATE_IN_FILE",
          candidateId: existingByEmail.get(row.email)?.id ?? null,
          applicationCreated: false,
        });
        continue;
      }
      seenInChunk.add(row.email);

      const existing = existingByEmail.get(row.email);
      if (existing) {
        let didUpdate = false;
        let wasMissing = false;

        if (dto.duplicateStrategy === "UPDATE") {
          const updateData: Prisma.CandidateUpdateManyMutationInput = {
            firstName: row.firstName,
            lastName: row.lastName,
            updatedAt: toInstant(),
          };
          if (row.displayName !== null) {
            updateData.displayName = row.displayName;
          }
          if (row.phone !== null) {
            updateData.phone = row.phone;
          }
          if (row.gender !== null) {
            updateData.gender = row.gender;
          }
          if (row.dateOfBirthIso !== null) {
            updateData.dateOfBirth = toUtcNoonDate(row.dateOfBirthIso);
          }

          let updateResult: { count: number };
          try {
            const toDateKey = (v: unknown): string | null => {
              if (!v) return null;
              if (v instanceof Date) return v.toISOString().slice(0, 10);
              return String(v).slice(0, 10);
            };
            const actualUpdateData: Prisma.CandidateUpdateManyMutationInput =
              {};
            const changedFields: string[] = [];
            if (row.firstName !== (existing.firstName ?? null)) {
              actualUpdateData.firstName = row.firstName;
              changedFields.push("firstName");
            }
            if (row.lastName !== (existing.lastName ?? null)) {
              actualUpdateData.lastName = row.lastName;
              changedFields.push("lastName");
            }
            if (
              row.displayName !== null &&
              row.displayName !== (existing.displayName ?? null)
            ) {
              actualUpdateData.displayName = row.displayName;
              changedFields.push("displayName");
            }
            if (row.phone !== null && row.phone !== (existing.phone ?? null)) {
              actualUpdateData.phone = row.phone;
              changedFields.push("phone");
            }
            if (
              row.gender !== null &&
              row.gender !== (existing.gender ?? null)
            ) {
              actualUpdateData.gender = row.gender;
              changedFields.push("gender");
            }
            if (
              row.dateOfBirthIso !== null &&
              row.dateOfBirthIso !== toDateKey(existing.dateOfBirth)
            ) {
              actualUpdateData.dateOfBirth = toUtcNoonDate(row.dateOfBirthIso);
              changedFields.push("dateOfBirth");
            }
            if (changedFields.length === 0) {
              updateResult = { count: 1 };
            } else {
              actualUpdateData.updatedAt = toInstant();
              updateResult = await runInTransaction(this.prisma, async (tx) => {
                const res = await tx.candidate.updateMany({
                  where: {
                    id: existing.id,
                    organizationId: orgId,
                    deletedAt: null,
                  },
                  data: actualUpdateData,
                });
                if (
                  res?.count > 0 &&
                  typeof tx.activityLog?.create === "function"
                ) {
                  await tx.activityLog.create({
                    data: {
                      id: crypto.randomUUID(),
                      organizationId: orgId,
                      candidateId: existing.id,
                      applicationId: null,
                      type: "NOTE_ADDED",
                      title: "Candidate Updated (Import)",
                      description: `Candidate updated via ${importSource} import (${changedFields.join(", ")}).`,
                      actorId,
                      actorName: authorName,
                      actorRole: authorRole,
                      metadata: {
                        action: "CANDIDATE_UPDATED",
                        subType: "CANDIDATE_UPDATED",
                        source: "CSV_IMPORT",
                        importSource,
                        fileName,
                        importBatchId,
                        changedFields,
                      },
                      updatedAt: toInstant(),
                    },
                  });
                }
                return res;
              });
            }
          } catch {
            failed++;
            rowResults.push({
              rowNumber: row.rowNumber,
              email: row.email,
              outcome: "FAILED",
              errorCode: "CREATE_FAILED",
              candidateId: existing.id,
              applicationCreated: false,
            });
            continue;
          }

          if (updateResult?.count === 0) {
            wasMissing = true;
          } else {
            didUpdate = true;
            updated++;
          }
        }

        if (wasMissing) {
          skipped++;
          rowResults.push({
            rowNumber: row.rowNumber,
            email: row.email,
            outcome: "SKIPPED",
            errorCode: null,
            candidateId: existing.id,
            applicationCreated: false,
          });
          continue;
        }

        let appCreated = false;
        let attachFailed = false;
        const shouldAttach =
          Boolean(dto.jobId) &&
          dto.attachExistingToJob &&
          !appliedCandidateIds.has(existing.id);

        if (shouldAttach && dto.jobId) {
          const attachResult = await this.tryCreateApplication({
            orgId,
            candidateId: existing.id,
            jobId: dto.jobId,
            jobTitle: jobInfo?.title ?? null,
            appliedStageId,
            orderIndex: nextOrderIndex++,
            sourceChannel: row.sourceChannel,
            appliedCandidateIds,
            actorId,
            actorName: authorName,
            actorRole: authorRole,
            importBatchId,
            importSource,
            fileName,
          });
          appCreated = attachResult.created;
          attachFailed = attachResult.failed;
          if (appCreated) {
            applicationsCreated++;
          }
        }

        if (attachFailed) {
          if (!didUpdate) {
            failed++;
          }
          rowResults.push({
            rowNumber: row.rowNumber,
            email: row.email,
            outcome: didUpdate ? "UPDATED" : "FAILED",
            errorCode: "CREATE_FAILED",
            candidateId: existing.id,
            applicationCreated: false,
          });
          continue;
        }

        if (!didUpdate) {
          skipped++;
        }

        rowResults.push({
          rowNumber: row.rowNumber,
          email: row.email,
          outcome: didUpdate ? "UPDATED" : "SKIPPED",
          errorCode: null,
          candidateId: existing.id,
          applicationCreated: appCreated,
        });
        continue;
      }

      const candidateId = crypto.randomUUID();
      let createOutcome: "CREATED" | "SKIPPED" | "FAILED" = "CREATED";
      try {
        await runInTransaction(this.prisma, async (tx) => {
          await tx.candidate.create({
            data: {
              id: candidateId,
              organizationId: orgId,
              firstName: row.firstName,
              lastName: row.lastName,
              displayName: row.displayName,
              gender: row.gender,
              dateOfBirth: toUtcNoonDate(row.dateOfBirthIso),
              email: row.email,
              phone: row.phone,
              updatedAt: toInstant(),
            },
          });

          const importedCandidateName =
            row.displayName || `${row.lastName} ${row.firstName}`.trim();

          if (typeof tx.activityLog?.create === "function") {
            await tx.activityLog.create({
              data: {
                id: crypto.randomUUID(),
                organizationId: orgId,
                candidateId,
                applicationId: null,
                type: "NOTE_ADDED",
                title: "Candidate Imported",
                description: `Candidate '${importedCandidateName}' was imported via ${importSource}.`,
                actorId,
                actorName: authorName,
                actorRole: authorRole,
                metadata: {
                  action: "CANDIDATE_CREATED",
                  subType: "CANDIDATE_CREATED",
                  source: "CSV_IMPORT",
                  importSource,
                  fileName,
                  importBatchId,
                  candidateName: importedCandidateName,
                },
                updatedAt: toInstant(),
              },
            });
          }

          if (row.notes && tx.candidateNote?.create) {
            await tx.candidateNote.create({
              data: {
                id: crypto.randomUUID(),
                organizationId: orgId,
                candidateId,
                authorId,
                authorName,
                authorRole,
                content: row.notes,
              },
            });
          }

          if (dto.jobId) {
            const applicationId = crypto.randomUUID();
            await tx.application.create({
              data: {
                id: applicationId,
                organizationId: orgId,
                candidateId,
                jobId: dto.jobId,
                stage: "APPLIED",
                ...(appliedStageId ? { stageId: appliedStageId } : {}),
                orderIndex: nextOrderIndex,
                sourceChannel: row.sourceChannel || SourcingChannel.OTHER,
                sourceDetails: "CSV Import",
                updatedAt: toInstant(),
              },
            });
            if (typeof tx.activityLog?.create === "function") {
              await tx.activityLog.create({
                data: {
                  id: crypto.randomUUID(),
                  organizationId: orgId,
                  candidateId,
                  applicationId,
                  type: "APPLIED",
                  title: "Application Created (Import)",
                  description: jobInfo?.title
                    ? `Imported application for ${jobInfo.title}.`
                    : "Imported application from file.",
                  actorId,
                  actorName: authorName,
                  actorRole: authorRole,
                  metadata: {
                    source: "CSV_IMPORT",
                    importSource,
                    fileName,
                    importBatchId,
                    jobId: dto.jobId,
                    jobTitle: jobInfo?.title ?? "",
                    sourceChannel: row.sourceChannel || SourcingChannel.OTHER,
                    candidateName: importedCandidateName,
                  },
                  updatedAt: toInstant(),
                },
              });
            }
          }
        });
      } catch (err: unknown) {
        if (isPrismaUniqueConstraintError(err)) {
          createOutcome = "SKIPPED";
        } else {
          createOutcome = "FAILED";
        }
      }

      if (createOutcome === "SKIPPED") {
        skipped++;
        rowResults.push({
          rowNumber: row.rowNumber,
          email: row.email,
          outcome: "SKIPPED",
          errorCode: null,
          candidateId: null,
          applicationCreated: false,
        });
        continue;
      }

      if (createOutcome === "FAILED") {
        failed++;
        rowResults.push({
          rowNumber: row.rowNumber,
          email: row.email,
          outcome: "FAILED",
          errorCode: "CREATE_FAILED",
          candidateId: null,
          applicationCreated: false,
        });
        continue;
      }

      existingByEmail.set(row.email, { id: candidateId });
      created++;

      const appCreated = Boolean(dto.jobId);
      if (appCreated) {
        appliedCandidateIds.add(candidateId);
        applicationsCreated++;
        nextOrderIndex++;
      }

      rowResults.push({
        rowNumber: row.rowNumber,
        email: row.email,
        outcome: "CREATED",
        errorCode: null,
        candidateId,
        applicationCreated: appCreated,
      });
    }

    const summary = {
      total: normalizedRows.length,
      created,
      updated,
      skipped,
      failed,
      applicationsCreated,
    };

    const writtenCount = created + updated + applicationsCreated;
    if (writtenCount > 0) {
      this.eventsService?.emit({
        type: "CANDIDATES_CHANGED",
        organizationId: orgId,
      });
      if (dto.jobId && applicationsCreated > 0) {
        this.eventsService?.emit({
          type: "APPLICATIONS_CHANGED",
          organizationId: orgId,
          data: { jobId: dto.jobId },
        });
      }
      this.eventsService?.emit({
        type: "ACTIVITIES_CHANGED",
        organizationId: orgId,
      });

      try {
        await this.auditLog?.logOrg(
          orgId,
          user?.id ?? null,
          AUDIT_ACTIONS.CANDIDATE_BULK_IMPORTED,
          AUDIT_RESOURCES.CANDIDATE,
          {
            totalRows: summary.total,
            created,
            updated,
            skipped,
            failed,
            applicationsCreated,
            duplicateStrategy: dto.duplicateStrategy,
            attachExistingToJob: dto.attachExistingToJob,
            batchFinal: dto.isFinalBatch,
            source: "CSV_IMPORT",
            importSource,
            ...(fileName ? { fileName } : {}),
            importBatchId,
            ...(jobInfo
              ? {
                  jobId: jobInfo.id,
                  jobTitle: jobInfo.title,
                  targetResource: AUDIT_RESOURCES.JOB,
                }
              : {}),
          },
          undefined,
          {
            targetId: null,
            targetLabel: jobInfo?.title || fileName || importSource,
          },
        );
      } catch {
        // Fail-open audit logging
      }
    }

    return {
      summary,
      rows: rowResults,
    };
  }
}
