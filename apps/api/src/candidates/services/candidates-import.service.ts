import { Inject, Injectable, Optional } from "@nestjs/common";
import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  Role,
  SourcingChannel,
  hasPermission,
  normalizeCandidatePhone,
  normalizeImportDate,
  normalizeImportGender,
  normalizeImportSourceChannel,
  normalizeNameInput,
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

const EMAIL_SCHEMA = z.string().email();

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
  const rawPhone = row.phone?.trim() || "";
  const phone = rawPhone || null;
  const normalizedPhone = normalizeCandidatePhone(phone);

  const rawGender = row.gender?.trim() || "";
  const parsedGender = rawGender ? normalizeImportGender(rawGender) : null;
  const hasInvalidGender = Boolean(rawGender && !parsedGender);

  const rawDob = row.dateOfBirth?.trim() || "";
  const dobResult = normalizeImportDate(rawDob);

  const notes = row.notes?.trim() || null;
  const sourceChannel = normalizeImportSourceChannel(row.sourceChannel);

  let errorCode: CandidateImportErrorCode | null = null;
  if (!email) {
    errorCode = "MISSING_EMAIL";
  } else if (!EMAIL_SCHEMA.safeParse(email).success) {
    errorCode = "INVALID_EMAIL";
  } else if (!firstName || !lastName) {
    errorCode = "MISSING_NAME";
  } else if (hasInvalidGender) {
    errorCode = "INVALID_GENDER";
  } else if (dobResult.invalid) {
    errorCode = "INVALID_DATE_OF_BIRTH";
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

  private async tryCreateApplication(params: {
    orgId: string;
    candidateId: string;
    jobId: string;
    appliedStageId: string | null;
    orderIndex: number;
    sourceChannel: SourcingChannel | null;
    appliedCandidateIds: Set<string>;
  }): Promise<boolean> {
    try {
      await runInTransaction(this.prisma, async (tx) => {
        await tx.application.create({
          data: {
            id: crypto.randomUUID(),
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
      });
      params.appliedCandidateIds.add(params.candidateId);
      return true;
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === "P2002") {
        params.appliedCandidateIds.add(params.candidateId);
        return false;
      }
      throw err;
    }
  }

  async previewImport(
    tenantOrgId: string | null | undefined,
    dto: CandidateImportPreviewInput,
    user?: ImportActorUser | null,
  ): Promise<CandidateImportPreviewResponse> {
    const orgId = this.requireOrgId(tenantOrgId);

    if (dto.jobId) {
      await this.assertJobImportAccess(orgId, dto.jobId, user);
    }

    const canViewCandidates = await this.hasActorPermission(
      orgId,
      "candidate:view",
      user,
    );

    const nameOrder = await resolveOrgNameDisplayOrder(this.prisma, orgId);
    const normalizedRows = dto.rows.map((row) => normalizeRow(row, nameOrder));

    const validEmails = Array.from(
      new Set(
        normalizedRows
          .filter((r) => !r.errorCode && r.email)
          .map((r) => r.email),
      ),
    );
    const hasValidPhones = normalizedRows.some(
      (r) => !r.errorCode && Boolean(r.normalizedPhone),
    );

    const orClauses: Prisma.CandidateWhereInput[] = [];
    if (validEmails.length > 0) {
      orClauses.push({ email: { in: validEmails } });
    }
    if (hasValidPhones) {
      orClauses.push({ phone: { not: null } });
    }

    const existingCandidates =
      canViewCandidates && orClauses.length > 0
        ? await this.prisma.candidate.findMany({
            where: {
              organizationId: orgId,
              deletedAt: null,
              OR: orClauses,
            },
            select: {
              id: true,
              email: true,
              phone: true,
            },
          })
        : [];

    const existingByEmail = new Map<
      string,
      { id: string; email: string; phone: string | null }
    >();
    const existingByNormalizedPhone = new Map<
      string,
      Array<{ id: string; email: string }>
    >();

    for (const cand of existingCandidates) {
      const lowerEmail = cand.email.trim().toLowerCase();
      existingByEmail.set(lowerEmail, cand);
      const normPhone = normalizeCandidatePhone(cand.phone);
      if (normPhone) {
        const list = existingByNormalizedPhone.get(normPhone) ?? [];
        list.push({ id: cand.id, email: lowerEmail });
        existingByNormalizedPhone.set(normPhone, list);
      }
    }

    const appliedCandidateIds = new Set<string>();
    if (canViewCandidates && dto.jobId && existingCandidates.length > 0) {
      const existingIds = existingCandidates.map((c) => c.id);
      const apps = await this.prisma.application.findMany({
        where: {
          organizationId: orgId,
          jobId: dto.jobId,
          deletedAt: null,
          candidateId: { in: existingIds },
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
            },
          })
        : [];

    const existingByEmail = new Map<string, { id: string }>();
    for (const cand of existingCandidates) {
      existingByEmail.set(cand.email.trim().toLowerCase(), { id: cand.id });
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
    const authorName = user?.name || user?.email || "Recruiter";
    const authorRole = user?.role || "RECRUITER";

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

          const updateResult = await runInTransaction(this.prisma, async (tx) =>
            tx.candidate.updateMany({
              where: {
                id: existing.id,
                organizationId: orgId,
                deletedAt: null,
              },
              data: updateData,
            }),
          );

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

        if (!didUpdate) {
          skipped++;
        }

        let appCreated = false;
        const shouldAttach =
          Boolean(dto.jobId) &&
          dto.attachExistingToJob &&
          !appliedCandidateIds.has(existing.id);

        if (shouldAttach && dto.jobId) {
          appCreated = await this.tryCreateApplication({
            orgId,
            candidateId: existing.id,
            jobId: dto.jobId,
            appliedStageId,
            orderIndex: nextOrderIndex++,
            sourceChannel: row.sourceChannel,
            appliedCandidateIds,
          });
          if (appCreated) {
            applicationsCreated++;
          }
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
        });
      } catch (err: unknown) {
        if ((err as { code?: string })?.code === "P2002") {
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

      let appCreated = false;
      if (dto.jobId) {
        appCreated = await this.tryCreateApplication({
          orgId,
          candidateId,
          jobId: dto.jobId,
          appliedStageId,
          orderIndex: nextOrderIndex++,
          sourceChannel: row.sourceChannel,
          appliedCandidateIds,
        });
        if (appCreated) {
          applicationsCreated++;
        }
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
            batchFinal: dto.isFinalBatch,
            ...(jobInfo ? { jobId: jobInfo.id, jobTitle: jobInfo.title } : {}),
          },
          undefined,
          {
            targetId: jobInfo?.id ?? null,
            targetLabel: jobInfo
              ? `CSV Import → ${jobInfo.title}`
              : "CSV Candidate Import",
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
