import { NotificationsService } from "../../notifications/notifications.service";
import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import crypto from "node:crypto";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  COVER_LETTER_MAX_LENGTH,
  CURRENT_PRIVACY_POLICY_VERSION,
  Role,
  SourcingChannel,
  formatCandidateDisplayName,
  hasPermission,
  isJobApplicationDeadlinePassed,
  isValidDateOnlyString,
  isValidHttpUrl,
  normalizeJobApplicationFormConfig,
  normalizeNameInput,
  parseCandidatePhone,
  resolveChannelFromDomain,
  resolveNameDisplayOrder,
  screeningAnswerSubmissionSchema,
  type CreateApplicationSchema,
  type PublicApplySchema,
  type ScreeningAnswerItem,
  type ScreeningAnswerValue,
  type ScreeningFileAnswer,
} from "@haihire/shared";
import type { Prisma } from "@prisma/client";
import { PermissionResolverService } from "../../auth/permission-resolver.service";
import { resolveOrgNameDisplayOrder } from "../../common/candidate-name.util";
import { assertValidTenantResumeKey } from "../../common/document-ref";
import { parseDomain } from "../../sourcing/services";
import {
  AppBadRequestException,
  AppConflictException,
  AppForbiddenException,
  AppNotFoundException,
} from "../../common/app-exception";
import { MinioService } from "../../minio/minio.service";
import { AbuseGuardService } from "../../common/abuse-guard.service";
import { CaptchaService } from "../../common/captcha.service";
import {
  PrismaService,
  runInTransaction,
  runWithSystemRlsBypass,
} from "../../prisma/prisma.service";
import { ActivitiesService } from "../../activities/activities.service";
import {
  EmailService,
  dispatchFlowEmailWithFallback,
} from "../../email/email.service";
import { buildDynamicEmailContext } from "../../email/variable-registry";
import {
  validateUploadedFile,
  sanitizeFilename,
} from "../../common/upload-utils";
import { fixUtf8String } from "../../common/doc-utils";
import { toInstant } from "../../common/date.util";
import { isPrismaUniqueConstraintError } from "../../common/prisma-error.util";
import { EventsService } from "../../events/events.service";
import { ApplicationsQueryService } from "./applications-query.service";
import { OrganizationsAuditLogService } from "../../organizations/services/organizations-audit-log.service";
import { AiScoringService } from "../../ai/ai-scoring.service";

function isCandidateEmailUniqueViolation(err: unknown): boolean {
  if (!isPrismaUniqueConstraintError(err)) return false;

  const message =
    err instanceof Error
      ? err.message
      : typeof (err as { message?: unknown }).message === "string"
        ? (err as { message: string }).message
        : "";
  let metaText = "";
  try {
    const meta = (err as { meta?: unknown }).meta;
    if (meta !== undefined) {
      metaText = JSON.stringify(meta);
    }
  } catch {
    metaText = "";
  }

  const combined = `${message} ${metaText}`.toLowerCase();
  if (
    combined.includes("jobid") ||
    combined.includes("application_candidateid_jobid_key")
  ) {
    return false;
  }
  return (
    combined.includes("uq_candidate_org_email_active") ||
    combined.includes("email")
  );
}

@Injectable()
export class ApplicationsSagaService {
  private readonly logger = new Logger(ApplicationsSagaService.name);
  private readonly query: ApplicationsQueryService;

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(MinioService)
    private readonly minioService: MinioService,
    @Inject(ActivitiesService)
    private readonly activitiesService: ActivitiesService,
    @Inject(EmailService)
    private readonly emailService: EmailService,
    @Optional()
    @InjectQueue("orphan-cleanup-queue")
    private readonly orphanCleanupQueue?: Queue,
    @Optional()
    @Inject(ApplicationsQueryService)
    queryService?: ApplicationsQueryService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(NotificationsService)
    private readonly notifications?: NotificationsService,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissionResolver?: PermissionResolverService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
    @Optional()
    @Inject(AiScoringService)
    private readonly aiScoringService?: AiScoringService,
    @Optional()
    @Inject(AbuseGuardService)
    private readonly abuseGuard?: AbuseGuardService,
    @Optional()
    @Inject(CaptchaService)
    private readonly captchaService?: CaptchaService,
  ) {
    this.query =
      queryService || new ApplicationsQueryService(prisma, activitiesService);
  }

  private async compensateMinioObject(
    objectToDelete: string,
    organizationId?: string | null,
  ): Promise<void> {
    if (!objectToDelete) return;
    try {
      await this.minioService.deleteFile(objectToDelete);
    } catch (compensationErr: unknown) {
      const errMsg =
        compensationErr instanceof Error
          ? compensationErr.message
          : String(compensationErr);
      if (this.orphanCleanupQueue) {
        try {
          await this.orphanCleanupQueue.add(
            "cleanup",
            {
              objectName: objectToDelete,
              reason: "transaction-rollback-compensation-failed",
              originalError: errMsg,
              enqueuedAt: new Date().toISOString(),
              organizationId: organizationId || undefined,
            },
            {
              attempts: 5,
              backoff: {
                type: "exponential",
                delay: 1000,
              },
              removeOnComplete: true,
              removeOnFail: false,
            },
          );
          this.logger.warn(
            `Compensating delete failed for ${objectToDelete}, queued for retry in DLQ: ${errMsg}`,
          );
        } catch (queueErr: unknown) {
          this.logger.error(
            `Failed to enqueue orphan file to cleanup queue: ${queueErr instanceof Error ? queueErr.message : String(queueErr)}`,
          );
        }
      } else {
        this.logger.warn(
          `Failed to delete MinIO file during transaction compensation: ${compensationErr instanceof Error ? compensationErr.message : String(compensationErr)}`,
        );
      }
    }
  }

  async create(
    dto: CreateApplicationSchema | PublicApplySchema,
    file?: Express.Multer.File,
    currentUser?: {
      id?: string;
      name?: string;
      email?: string;
      role?: string;
      organizationId?: string | null;
      isOwner?: boolean;
    } | null,
    screeningFiles?: Map<string, Express.Multer.File>,
    remoteIp?: string,
  ) {
    if (!dto.jobId) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.JOB_ID_REQUIRED,
        "Job ID is required to create an application.",
      );
    }

    const { job, isRecruiterMode } = await this.resolveAndAuthorizeJobContext(
      dto,
      currentUser,
    );

    const isAnonymousPublicApply = !isRecruiterMode;
    if (isAnonymousPublicApply && currentUser?.organizationId) {
      await this.captchaService?.verify(
        "captchaToken" in dto ? dto.captchaToken : undefined,
        remoteIp,
      );
    }
    if (
      isAnonymousPublicApply &&
      (!("privacyConsent" in dto) || dto.privacyConsent !== true)
    ) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Privacy policy consent is required to submit an application.",
      );
    }
    const rawResumeUrl =
      isRecruiterMode && "resumeUrl" in dto ? dto.resumeUrl : undefined;
    const rawResumeFileName =
      isRecruiterMode && "resumeFileName" in dto
        ? dto.resumeFileName
        : undefined;

    const {
      submittedPhone,
      effectiveCoverLetter,
      formConfig,
      parsedAnswersMap,
    } = this.parseAndValidateSubmission(
      dto,
      job,
      isRecruiterMode,
      file,
      rawResumeUrl,
      screeningFiles,
    );

    const precheckCandidateId = isAnonymousPublicApply
      ? undefined
      : dto.candidateId;
    const precheckEmail = (
      (dto as unknown as { email?: string }).email || dto.candidateEmail
    )
      ?.trim()
      .toLowerCase();

    const runSagaInTenant = async () => {
      await this.assertNoDuplicateApplicationPrecheck(
        job.organizationId,
        dto.jobId,
        precheckCandidateId,
        precheckEmail,
      );

      const uploadState: {
        uploadResult: {
          url: string;
          originalName: string;
          size: number;
          mimeType: string;
          fileName?: string;
        };
        uploadedFileInMinio: boolean;
        uploadedScreeningObjects: string[];
      } = {
        uploadResult: {
          url: "",
          originalName: "Candidate Resume",
          size: 0,
          mimeType: "application/pdf",
        },
        uploadedFileInMinio: false,
        uploadedScreeningObjects: [],
      };
      let dbCommitted = false;

      let created!: {
        id: string;
        sourceChannel?: string | null;
        sourceDetails?: string | null;
        utmCampaign?: string | null;
      };
      let attribution = {
        sourceChannel: SourcingChannel.DIRECT as SourcingChannel,
        sourceDetails: null as string | null,
        utmCampaign:
          ("utmCampaign" in dto ? dto.utmCampaign : undefined)?.trim() || null,
      };
      let createdNewCandidate: {
        id: string;
        name: string;
        email: string;
      } | null = null;

      try {
        const screeningAnswersSnapshot =
          await this.uploadApplicationAttachmentsAndBuildSnapshot({
            orgId: job.organizationId,
            file,
            rawResumeUrl,
            rawResumeFileName,
            formConfig,
            screeningFiles,
            parsedAnswersMap,
            uploadState,
          });

        // SAGA Step 2 & 3: Database writes inside atomic transaction with compensating action on failure
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const persisted = await runInTransaction(this.prisma, (tx) =>
              this.persistApplicationInTx(tx, {
                dto,
                job,
                isAnonymousPublicApply,
                submittedPhone,
                rawResumeUrl,
                effectiveCoverLetter,
                screeningAnswersSnapshot,
                uploadResult: uploadState.uploadResult,
                uploadedFileInMinio: uploadState.uploadedFileInMinio,
              }),
            );
            created = persisted.savedApp;
            attribution = persisted.attribution;
            createdNewCandidate = persisted.createdNewCandidate;
            dbCommitted = true;
            break;
          } catch (dbError) {
            if (
              attempt === 0 &&
              isCandidateEmailUniqueViolation(dbError) &&
              (isAnonymousPublicApply || !dto.candidateId)
            ) {
              continue;
            }
            if (isPrismaUniqueConstraintError(dbError)) {
              throw new AppConflictException(
                APP_ERROR_CODES.CANDIDATE_ALREADY_APPLIED,
                "This candidate has already applied to this job.",
              );
            }
            throw dbError;
          }
        }
      } catch (sagaError) {
        if (!dbCommitted) {
          // Step 3: Compensating action — rollback any MinIO files uploaded by this request
          if (
            uploadState.uploadedFileInMinio &&
            (uploadState.uploadResult.fileName || uploadState.uploadResult.url)
          ) {
            const objectToDelete =
              uploadState.uploadResult.fileName ||
              this.minioService.extractObjectName(uploadState.uploadResult.url);
            await this.compensateMinioObject(
              objectToDelete,
              job.organizationId,
            );
          }
          for (const screeningObjectKey of uploadState.uploadedScreeningObjects) {
            await this.compensateMinioObject(
              screeningObjectKey,
              job.organizationId,
            );
          }
        }
        throw sagaError;
      }

      const result = await this.query.findOne(created.id, job.organizationId);

      await this.dispatchPostCreateEffects({
        orgId: job.organizationId,
        job,
        result,
        attribution,
        isRecruiterMode,
        currentUser,
        createdNewCandidate,
        consent: {
          privacyConsentVersion:
            created && "privacyConsentVersion" in created
              ? ((created as { privacyConsentVersion?: string | null })
                  .privacyConsentVersion ?? null)
              : null,
          talentPoolConsent:
            created && "talentPoolConsent" in created
              ? Boolean(
                  (created as { talentPoolConsent?: boolean })
                    .talentPoolConsent,
                )
              : false,
        },
      });

      return result;
    };

    const result =
      job.organizationId &&
      typeof this.prisma.runWithTenantContext === "function"
        ? await this.prisma.runWithTenantContext(
            job.organizationId,
            runSagaInTenant,
          )
        : await runSagaInTenant();

    if (!isRecruiterMode) {
      return {
        id: result.id,
        jobId: result.jobId,
        stage: result.stage,
        createdAt: result.createdAt,
      };
    }
    return result;
  }

  private async resolveAndAuthorizeJobContext(
    dto: CreateApplicationSchema | PublicApplySchema,
    currentUser?: {
      id?: string;
      role?: string;
      organizationId?: string | null;
      isOwner?: boolean;
    } | null,
  ) {
    const jobId = dto.jobId as string;
    const { job, orgRow, verifiedMembership, isVerifiedOwner } =
      await runWithSystemRlsBypass(this.prisma, async (tx) => {
        const fetchedJob = await tx.job.findFirst({
          where: { id: jobId, deletedAt: null },
          select: {
            createdById: true,
            id: true,
            title: true,
            status: true,
            applicationDeadline: true,
            applicationFormConfig: true,
            organizationId: true,
            department: true,
            location: true,
          },
        });
        if (!fetchedJob) {
          return {
            job: null,
            orgRow: null,
            verifiedMembership: null,
            isVerifiedOwner: false,
          };
        }
        const fetchedOrg = fetchedJob.organizationId
          ? await tx.organization.findFirst({
              where: { id: fetchedJob.organizationId },
              select: { id: true, ownerId: true, deletedAt: true },
            })
          : null;

        let ownerMatch = false;
        let membership: { id: string; role: string } | null = null;
        if (
          currentUser?.id &&
          currentUser.organizationId &&
          fetchedJob.organizationId &&
          currentUser.organizationId === fetchedJob.organizationId &&
          fetchedOrg &&
          !fetchedOrg.deletedAt
        ) {
          ownerMatch = Boolean(fetchedOrg.ownerId === currentUser.id);
          if (
            !ownerMatch &&
            typeof tx.organizationMember?.findFirst === "function"
          ) {
            membership = (await tx.organizationMember.findFirst({
              where: {
                organizationId: fetchedJob.organizationId,
                userId: currentUser.id,
                organization: { deletedAt: null },
              },
              select: { id: true, role: true },
            })) as { id: string; role: string } | null;
          }
        }
        return {
          job: fetchedJob,
          orgRow: fetchedOrg,
          verifiedMembership: membership,
          isVerifiedOwner: ownerMatch,
        };
      });

    if (!job || orgRow?.deletedAt) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.JOB_NOT_FOUND,
        `Job with ID ${jobId} not found`,
      );
    }

    const isRecruiterMode = Boolean(
      currentUser &&
      job.organizationId &&
      currentUser.organizationId === job.organizationId &&
      (isVerifiedOwner || verifiedMembership),
    );

    const hasPublicApplicantFields = Boolean(
      (dto.candidateEmail || ("email" in dto && dto.email)) &&
      dto.firstName &&
      dto.lastName,
    );
    const isAnonymousDtoPayload = !currentUser && hasPublicApplicantFields;

    const hasAdminFields = Boolean(
      dto.candidateId ||
      ("resumeUrl" in dto && dto.resumeUrl) ||
      ("resumeFileName" in dto && dto.resumeFileName),
    );
    if (!isRecruiterMode && hasAdminFields && !isAnonymousDtoPayload) {
      if (currentUser && !currentUser.organizationId) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.VALIDATION_ERROR,
          "Administrative fields (candidateId, resumeUrl, resumeFileName) are not permitted for public or unattached applications.",
        );
      }
      if (
        currentUser?.organizationId &&
        job.organizationId &&
        currentUser.organizationId !== job.organizationId
      ) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
          "Cannot use administrative application fields without active membership in the target organization.",
        );
      }
      throw new AppForbiddenException(
        APP_ERROR_CODES.ORG_FORBIDDEN_ACTION,
        "Cannot use administrative application fields without active membership in the target organization.",
      );
    }

    if (isRecruiterMode) {
      const effectiveRole = (
        isVerifiedOwner
          ? Role.ADMIN
          : verifiedMembership?.role || currentUser?.role
      ) as Role | undefined;
      if (!isVerifiedOwner && effectiveRole !== Role.ADMIN) {
        const canCreate =
          this.permissionResolver && job.organizationId
            ? await this.permissionResolver.resolvePermission(
                job.organizationId,
                effectiveRole as Role,
                "application:create",
              )
            : hasPermission(
                (effectiveRole as string) || "",
                "application:create",
              );

        if (!canCreate) {
          throw new AppForbiddenException(
            APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
            "Insufficient permissions to create applications.",
          );
        }
      }
    }

    if (job.status !== "PUBLISHED") {
      throw new AppBadRequestException(
        APP_ERROR_CODES.JOB_NOT_ACCEPTING_APPLICATIONS,
        "This job is not currently accepting applications.",
      );
    }

    if (isJobApplicationDeadlinePassed(job.applicationDeadline)) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.JOB_NOT_ACCEPTING_APPLICATIONS,
        "The application deadline for this job has passed.",
      );
    }

    return { job, isRecruiterMode };
  }

  private parseAndValidateSubmission(
    dto: CreateApplicationSchema | PublicApplySchema,
    job: { applicationFormConfig?: unknown },
    isRecruiterMode: boolean,
    file?: Express.Multer.File,
    rawResumeUrl?: string,
    screeningFiles?: Map<string, Express.Multer.File>,
  ) {
    const rawCoverLetter =
      "coverLetter" in dto && typeof dto.coverLetter === "string"
        ? dto.coverLetter.trim()
        : "";
    if (rawCoverLetter.length > COVER_LETTER_MAX_LENGTH) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        `Cover letter must be ${COVER_LETTER_MAX_LENGTH} characters or fewer.`,
      );
    }

    const parsedAnswersMap = new Map<string, ScreeningAnswerValue>();
    const rawScreeningAnswersStr =
      "screeningAnswers" in dto && typeof dto.screeningAnswers === "string"
        ? dto.screeningAnswers.trim()
        : "";
    if (rawScreeningAnswersStr) {
      let decoded: unknown;
      try {
        decoded = JSON.parse(rawScreeningAnswersStr);
      } catch {
        throw new AppBadRequestException(
          APP_ERROR_CODES.VALIDATION_ERROR,
          "Invalid screening answers JSON payload.",
        );
      }
      if (!Array.isArray(decoded)) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.VALIDATION_ERROR,
          "Screening answers must be an array.",
        );
      }
      for (const item of decoded) {
        const parsedItem = screeningAnswerSubmissionSchema.safeParse(item);
        if (!parsedItem.success) {
          throw new AppBadRequestException(
            APP_ERROR_CODES.VALIDATION_ERROR,
            parsedItem.error.issues[0]?.message ||
              "Invalid screening answer entry.",
          );
        }
        parsedAnswersMap.set(
          parsedItem.data.questionId,
          parsedItem.data.answer,
        );
      }
    }

    const rawJobFormConfig = (job as { applicationFormConfig?: unknown })
      .applicationFormConfig;
    const hasExplicitFormConfig =
      rawJobFormConfig !== null && rawJobFormConfig !== undefined;
    const formConfig = normalizeJobApplicationFormConfig(rawJobFormConfig);
    const rawSubmittedPhone =
      (dto as unknown as { phone?: string }).phone || dto.candidatePhone;
    const submittedPhoneResult = parseCandidatePhone(rawSubmittedPhone);
    if (submittedPhoneResult.invalid) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        "Invalid phone number format.",
      );
    }
    const submittedPhone = submittedPhoneResult.value;

    if (!isRecruiterMode && hasExplicitFormConfig) {
      if (formConfig.phone === "required" && !submittedPhone) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.VALIDATION_ERROR,
          "Phone number is required for this job application.",
        );
      }
      if (formConfig.resume === "required" && !file && !rawResumeUrl) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.VALIDATION_ERROR,
          "Resume / CV file is required for this job application.",
        );
      }
      if (formConfig.coverLetter === "required" && !rawCoverLetter) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.VALIDATION_ERROR,
          "Cover letter is required for this job application.",
        );
      }
      for (const question of formConfig.screeningQuestions) {
        const answer = parsedAnswersMap.get(question.id) ?? null;
        if (question.type === "yes_no") {
          if (answer !== null && typeof answer !== "boolean") {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Invalid yes/no answer for "${question.text}".`,
            );
          }
          if (question.required && typeof answer !== "boolean") {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Screening question "${question.text}" is required.`,
            );
          }
        } else if (question.type === "multiple_choice") {
          const validOptions = new Set(question.options ?? []);
          if (answer !== null && !Array.isArray(answer)) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Invalid choice list for "${question.text}".`,
            );
          }
          const normalizedArr = Array.isArray(answer)
            ? answer.filter((v) => typeof v === "string" && validOptions.has(v))
            : [];
          if (Array.isArray(answer) && normalizedArr.length !== answer.length) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Invalid choice option selected for "${question.text}".`,
            );
          }
          if (question.required && normalizedArr.length === 0) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Screening question "${question.text}" is required.`,
            );
          }
        } else if (question.type === "single_choice") {
          const validOptions = new Set(question.options ?? []);
          const strVal = typeof answer === "string" ? answer.trim() : "";
          if (strVal && !validOptions.has(strVal)) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Invalid choice option selected for "${question.text}".`,
            );
          }
          if (question.required && !strVal) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Screening question "${question.text}" is required.`,
            );
          }
        } else if (question.type === "number") {
          const rawStr =
            typeof answer === "number"
              ? String(answer)
              : typeof answer === "string"
                ? answer.trim()
                : "";
          if (rawStr) {
            const parsedNum = Number(rawStr);
            if (!Number.isFinite(parsedNum)) {
              throw new AppBadRequestException(
                APP_ERROR_CODES.VALIDATION_ERROR,
                `Invalid number answer for "${question.text}".`,
              );
            }
          } else if (question.required) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Screening question "${question.text}" is required.`,
            );
          }
        } else if (question.type === "date") {
          const strVal = typeof answer === "string" ? answer.trim() : "";
          if (strVal && !isValidDateOnlyString(strVal)) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Invalid date answer for "${question.text}".`,
            );
          }
          if (question.required && !strVal) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Screening question "${question.text}" is required.`,
            );
          }
        } else if (question.type === "url") {
          const strVal = typeof answer === "string" ? answer.trim() : "";
          if (strVal && !isValidHttpUrl(strVal)) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Invalid URL answer for "${question.text}".`,
            );
          }
          if (question.required && !strVal) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Screening question "${question.text}" is required.`,
            );
          }
        } else if (question.type === "file_upload") {
          const qFile = screeningFiles?.get(question.id);
          if (qFile) {
            validateUploadedFile(qFile);
          } else if (question.required) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Screening question "${question.text}" requires a PDF upload.`,
            );
          }
        } else {
          const strVal = typeof answer === "string" ? answer.trim() : "";
          if (question.required && !strVal) {
            throw new AppBadRequestException(
              APP_ERROR_CODES.VALIDATION_ERROR,
              `Screening question "${question.text}" is required.`,
            );
          }
        }
      }
    }

    const effectiveCoverLetter =
      hasExplicitFormConfig && formConfig.coverLetter === "hidden"
        ? null
        : rawCoverLetter || null;

    return {
      submittedPhone,
      effectiveCoverLetter,
      formConfig,
      parsedAnswersMap,
    };
  }

  private async assertNoDuplicateApplicationPrecheck(
    organizationId: string | null,
    jobId: string,
    precheckCandidateId?: string,
    precheckEmail?: string,
  ): Promise<void> {
    // Fast pre-check for duplicate (candidate, job) before uploading CV to MinIO.
    // The in-transaction check + DB unique index remain the authoritative concurrency guard.
    if (
      !organizationId ||
      typeof this.prisma.application?.findFirst !== "function"
    ) {
      return;
    }

    let existingCandidateId = precheckCandidateId;
    if (
      !existingCandidateId &&
      precheckEmail &&
      typeof this.prisma.candidate?.findFirst === "function"
    ) {
      const matchedCandidate = await this.prisma.candidate.findFirst({
        where: {
          organizationId,
          email: precheckEmail,
          deletedAt: null,
        },
        select: { id: true },
      });
      existingCandidateId = matchedCandidate?.id;
    }

    if (existingCandidateId) {
      const duplicateApp = await this.prisma.application.findFirst({
        where: {
          candidateId: existingCandidateId,
          jobId,
          organizationId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (duplicateApp) {
        throw new AppConflictException(
          APP_ERROR_CODES.CANDIDATE_ALREADY_APPLIED,
          "Candidate has already applied to this job.",
        );
      }
    }
  }

  private async uploadApplicationAttachmentsAndBuildSnapshot(params: {
    orgId: string | null;
    file?: Express.Multer.File;
    rawResumeUrl?: string;
    rawResumeFileName?: string;
    formConfig: ReturnType<typeof normalizeJobApplicationFormConfig>;
    screeningFiles?: Map<string, Express.Multer.File>;
    parsedAnswersMap: Map<string, ScreeningAnswerValue>;
    uploadState: {
      uploadResult: {
        url: string;
        originalName: string;
        size: number;
        mimeType: string;
        fileName?: string;
      };
      uploadedFileInMinio: boolean;
      uploadedScreeningObjects: string[];
    };
  }): Promise<ScreeningAnswerItem[] | null> {
    const {
      orgId,
      file,
      rawResumeUrl,
      rawResumeFileName,
      formConfig,
      screeningFiles,
      parsedAnswersMap,
      uploadState,
    } = params;

    // Check organization storage quota once before uploading any files
    if (orgId && this.abuseGuard) {
      let totalIncomingBytes = file?.size ?? 0;
      for (const q of formConfig.screeningQuestions) {
        if (q.type !== "file_upload") continue;
        const qFile = screeningFiles?.get(q.id);
        if (qFile?.size) {
          totalIncomingBytes += qFile.size;
        }
      }
      if (totalIncomingBytes > 0) {
        await this.abuseGuard.assertOrgStorageQuota(orgId, totalIncomingBytes);
      }
    }

    // 1. Upload CV to MinIO S3 Object Storage if file is provided (SAGA Step 1: Pre-transaction storage upload)
    if (file) {
      validateUploadedFile(file);
      uploadState.uploadResult = await this.minioService.uploadFile(
        file,
        "resumes",
        orgId,
      );
      uploadState.uploadResult.originalName = sanitizeFilename(
        fixUtf8String(file.originalname || "resume.pdf"),
      );
      uploadState.uploadedFileInMinio = true;
    } else if (rawResumeUrl) {
      if (orgId) {
        assertValidTenantResumeKey(
          rawResumeUrl,
          orgId,
          (url) => this.minioService.extractObjectName(url),
          undefined,
          undefined,
          (
            this.minioService as unknown as { getBucketName?: () => string }
          ).getBucketName?.(),
        );
      }
      uploadState.uploadResult = {
        url: rawResumeUrl,
        originalName: rawResumeFileName || "Candidate Resume",
        size: 0,
        mimeType: "application/pdf",
      };
    }

    // Upload per-question PDF attachments to MinIO in the same SAGA upload phase
    const uploadedScreeningAnswers = new Map<string, ScreeningFileAnswer>();
    for (const q of formConfig.screeningQuestions) {
      if (q.type !== "file_upload") continue;
      const qFile = screeningFiles?.get(q.id);
      if (!qFile) continue;
      validateUploadedFile(qFile);
      const uploadedScreening = await this.minioService.uploadFile(
        qFile,
        "screening-files",
        orgId,
      );
      const cleanName = sanitizeFilename(
        fixUtf8String(qFile.originalname || "attachment.pdf"),
      );
      const objKey =
        uploadedScreening.fileName ||
        this.minioService.extractObjectName(uploadedScreening.url);
      if (objKey) {
        uploadState.uploadedScreeningObjects.push(objKey);
      }
      uploadedScreeningAnswers.set(q.id, {
        url: uploadedScreening.url,
        fileName: cleanName,
        mimeType: uploadedScreening.mimeType || "application/pdf",
        size: uploadedScreening.size ?? qFile.size ?? 0,
      });
    }

    if (formConfig.screeningQuestions.length === 0) {
      return null;
    }

    return formConfig.screeningQuestions.map((q) => {
      if (q.type === "file_upload") {
        return {
          questionId: q.id,
          questionText: q.text,
          questionType: q.type,
          answer: uploadedScreeningAnswers.get(q.id) ?? null,
        };
      }
      const rawVal = parsedAnswersMap.get(q.id);
      let cleanVal: ScreeningAnswerValue = null;
      if (q.type === "number") {
        if (typeof rawVal === "number" && Number.isFinite(rawVal)) {
          cleanVal = rawVal;
        } else if (typeof rawVal === "string" && rawVal.trim()) {
          const parsedNum = Number(rawVal.trim());
          cleanVal = Number.isFinite(parsedNum) ? parsedNum : null;
        }
      } else if (typeof rawVal === "string") {
        cleanVal = rawVal.trim() || null;
      } else if (typeof rawVal === "boolean") {
        cleanVal = rawVal;
      } else if (Array.isArray(rawVal)) {
        const items = rawVal.map((x) => x.trim()).filter(Boolean);
        cleanVal = items.length > 0 ? items : null;
      }
      return {
        questionId: q.id,
        questionText: q.text,
        questionType: q.type,
        answer: cleanVal,
      };
    });
  }

  private async persistApplicationInTx(
    tx: Prisma.TransactionClient,
    params: {
      dto: CreateApplicationSchema | PublicApplySchema;
      job: { organizationId: string | null };
      isAnonymousPublicApply: boolean;
      submittedPhone: string | null;
      rawResumeUrl?: string;
      effectiveCoverLetter: string | null;
      screeningAnswersSnapshot: ScreeningAnswerItem[] | null;
      uploadResult: {
        url: string;
        originalName: string;
        size: number;
        mimeType: string;
      };
      uploadedFileInMinio: boolean;
    },
  ) {
    const {
      dto,
      job,
      isAnonymousPublicApply,
      submittedPhone,
      rawResumeUrl,
      effectiveCoverLetter,
      screeningAnswersSnapshot,
      uploadResult,
      uploadedFileInMinio,
    } = params;

    let trackingLinkId: string | null = null;
    let sourceChannel: SourcingChannel = SourcingChannel.DIRECT;
    let sourceDetails: string | null = null;
    let referrerDomain: string | null = null;
    let utmSource: string | null =
      ("utmSource" in dto ? dto.utmSource : undefined)?.trim() || null;
    let utmMedium: string | null =
      ("utmMedium" in dto ? dto.utmMedium : undefined)?.trim() || null;
    let utmCampaign: string | null =
      ("utmCampaign" in dto ? dto.utmCampaign : undefined)?.trim() || null;
    let utmTerm: string | null =
      ("utmTerm" in dto ? dto.utmTerm : undefined)?.trim() || null;
    let utmContent: string | null =
      ("utmContent" in dto ? dto.utmContent : undefined)?.trim() || null;

    const orgId = job.organizationId;
    if (!orgId) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.JOB_INVALID_ORGANIZATION,
        "Target job does not belong to a valid organization.",
      );
    }

    if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === "function") {
      await tx.$queryRaw`SELECT "id" FROM "job" WHERE "id" = ${dto.jobId} AND "deletedAt" IS NULL FOR SHARE`;
      await tx.$queryRaw`SELECT "id" FROM "organization" WHERE "id" = ${orgId} AND "deletedAt" IS NULL FOR SHARE`;
    }

    const [freshJob, freshOrg] = await Promise.all([
      tx.job.findFirst({
        where: {
          id: dto.jobId,
          organizationId: orgId,
          deletedAt: null,
        },
        select: {
          id: true,
          status: true,
          applicationDeadline: true,
        },
      }),
      tx.organization.findFirst({
        where: { id: orgId, deletedAt: null },
        select: { id: true },
      }),
    ]);

    if (!freshJob || !freshOrg) {
      throw new AppNotFoundException(
        APP_ERROR_CODES.JOB_NOT_FOUND,
        `Job with ID ${dto.jobId} not found`,
      );
    }
    if (freshJob.status !== "PUBLISHED") {
      throw new AppBadRequestException(
        APP_ERROR_CODES.JOB_NOT_ACCEPTING_APPLICATIONS,
        "This job is not currently accepting applications.",
      );
    }
    if (isJobApplicationDeadlinePassed(freshJob.applicationDeadline)) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.JOB_NOT_ACCEPTING_APPLICATIONS,
        "The application deadline for this job has passed.",
      );
    }

    // 2. Resolve or create Candidate
    const candidateEmail = (
      (dto as unknown as { email?: string }).email || dto.candidateEmail
    )
      ?.trim()
      .toLowerCase();
    const candidatePhone = submittedPhone;
    const trackingToken =
      (
        (dto as unknown as { trackingToken?: string }).trackingToken || dto.ref
      )?.trim() || null;

    // Strip caller-supplied admin fields if caller is anonymous / public apply
    let candidateId = isAnonymousPublicApply ? undefined : dto.candidateId;
    const nameOrder = await resolveOrgNameDisplayOrder(tx, orgId);
    let applicantName = "";
    let createdNewCandidate: {
      id: string;
      name: string;
      email: string;
    } | null = null;

    if (!candidateId) {
      const firstName = normalizeNameInput(dto.firstName);
      const lastName = normalizeNameInput(dto.lastName);
      if (!candidateEmail || !firstName || !lastName) {
        throw new AppBadRequestException(
          APP_ERROR_CODES.CANDIDATE_INFO_REQUIRED,
          "Either candidateId or both firstName/lastName and candidateEmail are required.",
        );
      }

      const displayName = dto.displayName?.trim() || null;
      applicantName = formatCandidateDisplayName(
        { firstName, lastName, displayName },
        nameOrder,
      );

      const existingCandidate = await tx.candidate.findFirst({
        where: {
          organizationId: orgId,
          email: candidateEmail,
          deletedAt: null,
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          displayName: true,
          phone: true,
        },
      });

      if (existingCandidate) {
        candidateId = existingCandidate.id;
        applicantName = formatCandidateDisplayName(
          existingCandidate,
          nameOrder,
        );
        if (!existingCandidate.phone && candidatePhone) {
          await tx.candidate.updateMany({
            where: {
              id: existingCandidate.id,
              organizationId: orgId,
              deletedAt: null,
            },
            data: {
              phone: candidatePhone,
              updatedAt: toInstant(),
            },
          });
        }
      } else {
        const newCandidate = await tx.candidate.create({
          data: {
            id: crypto.randomUUID(),
            organizationId: orgId,
            firstName,
            lastName,
            displayName,
            email: candidateEmail,
            phone: candidatePhone,
            resumeUrl: uploadResult.url || null,
            resumeFileName: uploadResult.originalName || null,
            resumeFileSize: uploadResult.size || null,
            resumeMimeType: uploadResult.mimeType || "application/pdf",
            updatedAt: toInstant(),
          },
        });
        candidateId = newCandidate.id;
        createdNewCandidate = {
          id: newCandidate.id,
          name: applicantName,
          email: candidateEmail,
        };
      }
    } else {
      // Validate candidate exists and belongs to the same organization as the target job
      const existingCandidate = await tx.candidate.findFirst({
        where: { id: candidateId as string, deletedAt: null },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          displayName: true,
          organizationId: true,
          resumeUrl: true,
          resumeFileName: true,
          resumeFileSize: true,
          resumeMimeType: true,
        },
      });

      if (!existingCandidate) {
        throw new AppNotFoundException(
          APP_ERROR_CODES.CANDIDATE_NOT_FOUND,
          `Candidate with ID ${candidateId} not found`,
        );
      }
      applicantName = formatCandidateDisplayName(existingCandidate, nameOrder);
      if (
        job.organizationId &&
        existingCandidate.organizationId !== job.organizationId
      ) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.CANDIDATE_ORG_MISMATCH,
          "Candidate does not belong to the target job's organization.",
        );
      }

      if (!uploadedFileInMinio && rawResumeUrl) {
        const matchesPrimary = existingCandidate.resumeUrl === rawResumeUrl;
        let matchesDoc = false;
        if (!matchesPrimary) {
          const doc = await tx.candidateDocument.findFirst({
            where: {
              candidateId: existingCandidate.id,
              url: rawResumeUrl,
            },
            select: { id: true },
          });
          matchesDoc = Boolean(doc);
        }
        if (!matchesPrimary && !matchesDoc) {
          throw new AppForbiddenException(
            APP_ERROR_CODES.FORBIDDEN,
            "Referenced resume does not belong to this candidate.",
          );
        }
        if (matchesPrimary) {
          uploadResult.size = existingCandidate.resumeFileSize || 0;
          uploadResult.mimeType =
            existingCandidate.resumeMimeType || "application/pdf";
        }
      }
    }

    const existingApplication = await tx.application.findFirst({
      where: {
        candidateId: candidateId as string,
        jobId: dto.jobId,
        deletedAt: null,
      },
      select: { id: true },
    });

    if (existingApplication) {
      throw new AppConflictException(
        APP_ERROR_CODES.CANDIDATE_ALREADY_APPLIED,
        "Candidate has already applied to this job.",
      );
    }

    let maxOrder = -1;
    if (
      typeof (tx.application as { aggregate?: unknown }).aggregate ===
      "function"
    ) {
      const orderAgg = await tx.application.aggregate({
        where: { jobId: dto.jobId, deletedAt: null },
        _max: { orderIndex: true },
      });
      maxOrder = orderAgg._max.orderIndex ?? -1;
    } else {
      const existingApps = await tx.application.findMany({
        where: { jobId: dto.jobId, deletedAt: null },
        select: { orderIndex: true },
      });
      maxOrder =
        existingApps.length > 0
          ? Math.max(...existingApps.map((a) => a.orderIndex || 0))
          : -1;
    }

    // 5. Resolve Sourcing / Attribution
    if (trackingToken) {
      const link = await tx.trackingLink.findFirst({
        where: { token: trackingToken as string, deletedAt: null },
        select: {
          id: true,
          organizationId: true,
          source: true,
          customSource: true,
          campaign: true,
          utmSource: true,
          utmMedium: true,
          utmCampaign: true,
          utmTerm: true,
          utmContent: true,
          isActive: true,
          deletedAt: true,
        },
      });

      if (
        link &&
        !link.deletedAt &&
        link.isActive &&
        (!job.organizationId || link.organizationId === job.organizationId)
      ) {
        trackingLinkId = link.id;
        sourceChannel =
          (link.source as SourcingChannel) || SourcingChannel.DIRECT;
        sourceDetails = link.customSource || null;
        if (!utmSource && link.utmSource) {
          utmSource = link.utmSource;
        }
        if (!utmMedium && link.utmMedium) {
          utmMedium = link.utmMedium;
        }
        if (!utmCampaign && (link.utmCampaign || link.campaign)) {
          utmCampaign = link.utmCampaign || link.campaign;
        }
        if (!utmTerm && link.utmTerm) {
          utmTerm = link.utmTerm;
        }
        if (!utmContent && link.utmContent) {
          utmContent = link.utmContent;
        }
      }
    }

    if (!trackingLinkId && dto.referrer) {
      referrerDomain = parseDomain(dto.referrer);
      if (referrerDomain) {
        sourceChannel = resolveChannelFromDomain(referrerDomain);
      }
    }

    if (
      !isAnonymousPublicApply &&
      !trackingLinkId &&
      !referrerDomain &&
      dto.sourceChannel
    ) {
      sourceChannel = dto.sourceChannel as SourcingChannel;
    }

    if (isAnonymousPublicApply && !trackingLinkId && !referrerDomain) {
      sourceChannel = SourcingChannel.DIRECT;
    }

    // 6. Resolve APPLIED pipeline stage if initialized and save Application record
    const appliedPipelineStage =
      typeof (
        tx as unknown as {
          pipelineStage?: {
            findFirst?: (args: unknown) => Promise<{ id: string } | null>;
          };
        }
      ).pipelineStage?.findFirst === "function"
        ? await (
            tx as unknown as {
              pipelineStage: {
                findFirst: (args: unknown) => Promise<{ id: string } | null>;
              };
            }
          ).pipelineStage.findFirst({
            where: {
              organizationId: orgId,
              jobId: dto.jobId,
              category: "APPLIED",
            },
            select: { id: true },
          })
        : null;

    const hasPrivacyConsent =
      "privacyConsent" in dto && dto.privacyConsent === true;
    const hasTalentPoolConsent =
      hasPrivacyConsent &&
      "talentPoolConsent" in dto &&
      dto.talentPoolConsent === true;
    const now = toInstant();

    const savedApp = await tx.application.create({
      data: {
        id: crypto.randomUUID(),
        organizationId: orgId,
        candidateId: candidateId as string,
        jobId: dto.jobId,
        stage: "APPLIED",
        ...(appliedPipelineStage ? { stageId: appliedPipelineStage.id } : {}),
        resumeUrl: uploadResult.url || null,
        resumeFileName: uploadResult.originalName || null,
        resumeFileSize: uploadResult.size || null,
        resumeMimeType: uploadResult.mimeType || "application/pdf",
        coverLetter: effectiveCoverLetter,
        ...(screeningAnswersSnapshot
          ? {
              screeningAnswers:
                screeningAnswersSnapshot as unknown as Prisma.InputJsonValue,
            }
          : {}),
        ...(hasPrivacyConsent
          ? {
              privacyConsentAcceptedAt: now,
              privacyConsentVersion: CURRENT_PRIVACY_POLICY_VERSION,
            }
          : {}),
        talentPoolConsent: hasTalentPoolConsent,
        orderIndex: maxOrder + 1,
        trackingLinkId,
        sourceChannel,
        sourceDetails,
        referrerDomain,
        utmSource,
        utmMedium,
        utmCampaign,
        utmTerm,
        utmContent,
        updatedAt: now,
      },
    });

    if (dto.notes && dto.notes.trim()) {
      await tx.applicationNote.create({
        data: {
          organizationId: orgId,
          applicationId: savedApp.id,
          authorId: candidateId as string,
          authorName: applicantName || "Applicant",
          authorRole: "APPLICANT",
          content: dto.notes.trim(),
        },
      });
    }

    return {
      savedApp,
      attribution: { sourceChannel, sourceDetails, utmCampaign },
      createdNewCandidate,
    };
  }

  private async dispatchPostCreateEffects(params: {
    orgId: string | null;
    job: {
      id: string;
      title: string;
      department?: string | null;
      location?: string | null;
      createdById?: string | null;
    };
    result: Awaited<ReturnType<ApplicationsQueryService["findOne"]>>;
    attribution: {
      sourceChannel: SourcingChannel;
      sourceDetails: string | null;
      utmCampaign: string | null;
    };
    isRecruiterMode: boolean;
    currentUser?: {
      id?: string;
      name?: string;
      email?: string;
      role?: string;
    } | null;
    createdNewCandidate?: {
      id: string;
      name: string;
      email: string;
    } | null;
    consent?: {
      privacyConsentVersion?: string | null;
      talentPoolConsent?: boolean;
    };
  }): Promise<void> {
    const {
      orgId,
      job,
      result,
      attribution,
      isRecruiterMode,
      currentUser,
      createdNewCandidate,
      consent,
    } = params;
    if (!orgId) return;

    const { sourceChannel, sourceDetails, utmCampaign } = attribution;

    if (createdNewCandidate) {
      const isStaffCreated = Boolean(isRecruiterMode && currentUser);
      try {
        await this.activitiesService.createActivity({
          organizationId: orgId,
          candidateId: createdNewCandidate.id,
          applicationId: result.id,
          type: "NOTE_ADDED",
          title: "Candidate Created",
          description: `Candidate profile created via ${isRecruiterMode ? "recruiter" : "public"} application for ${job.title}`,
          actorId: isStaffCreated ? currentUser?.id : undefined,
          actorName: isStaffCreated
            ? currentUser?.name || currentUser?.email || "HR Team"
            : createdNewCandidate.name || createdNewCandidate.email,
          actorRole: isStaffCreated
            ? currentUser?.role || "RECRUITER"
            : "CANDIDATE",
          metadata: {
            action: AUDIT_ACTIONS.CANDIDATE_CREATED,
            subType: AUDIT_ACTIONS.CANDIDATE_CREATED,
            source: isRecruiterMode ? "RECRUITER_APPLY" : "PUBLIC_APPLY",
            jobId: job.id,
            jobTitle: job.title,
          },
        });
      } catch {
        // Fail-open activity logging
      }
      try {
        await this.auditLog?.logOrg(
          orgId,
          isRecruiterMode ? (currentUser?.id ?? null) : null,
          AUDIT_ACTIONS.CANDIDATE_CREATED,
          AUDIT_RESOURCES.CANDIDATE,
          {
            email: createdNewCandidate.email,
            jobId: job.id,
            mode: isRecruiterMode ? "RECRUITER" : "PUBLIC",
          },
          undefined,
          {
            targetId: createdNewCandidate.id,
            targetLabel: createdNewCandidate.name || createdNewCandidate.email,
          },
        );
      } catch {
        // Fail-open audit logging
      }
    }

    if (result.candidate) {
      const isStaffCreated = Boolean(isRecruiterMode && currentUser);
      await this.activitiesService.createActivity({
        organizationId: orgId,
        candidateId: result.candidate.id,
        applicationId: result.id,
        type: "APPLIED",
        title: "Application Submitted",
        description: `Applied for ${job.title}`,
        actorId: isStaffCreated ? currentUser?.id : undefined,
        actorName: isStaffCreated
          ? currentUser?.name || currentUser?.email || "HR Team"
          : result.candidateName || result.candidate.name,
        actorRole: isStaffCreated
          ? currentUser?.role || "RECRUITER"
          : "CANDIDATE",
        metadata: {
          jobId: job.id,
          jobTitle: job.title,
          resumeFileName: result.resumeFileName,
          sourceChannel,
          sourceDetails,
          utmCampaign,
          ...(consent?.privacyConsentVersion
            ? { privacyConsentVersion: consent.privacyConsentVersion }
            : {}),
          ...(typeof consent?.talentPoolConsent === "boolean"
            ? { talentPoolConsent: consent.talentPoolConsent }
            : {}),
        },
      });

      if (result.candidate.email) {
        const candidate = result.candidate;
        const candidateEmail = candidate.email;
        try {
          await dispatchFlowEmailWithFallback(this.emailService, {
            organizationId: orgId,
            flowKey: "APPLICATION_RECEIVED",
            legacyType: "APPLICATION_CONFIRMATION",
            to: candidateEmail,
            candidateId: candidate.id,
            applicationId: result.id,
            resolveVariables: async () => {
              const org =
                typeof this.prisma.organization?.findFirst === "function"
                  ? await this.prisma.organization.findFirst({
                      where: { id: orgId, deletedAt: null },
                      select: { name: true, nameDisplayOrder: true },
                    })
                  : null;
              const orgName = org?.name || "Company";
              const orgOrder = resolveNameDisplayOrder(org?.nameDisplayOrder);
              const resolvedCandidateName = formatCandidateDisplayName(
                candidate,
                orgOrder,
              );
              return {
                recipientName: resolvedCandidateName,
                variables: buildDynamicEmailContext({
                  candidate: {
                    name: resolvedCandidateName,
                    email: candidateEmail,
                    phone: candidate.phone,
                  },
                  job: {
                    title: job.title,
                    department: job.department,
                    location: job.location,
                  },
                  organization: { name: orgName },
                }),
              };
            },
          });
        } catch (emailErr) {
          this.logger.warn(
            `Failed to send confirmation email: ${emailErr instanceof Error ? emailErr.message : String(emailErr)}`,
          );
        }
      }
    }

    await this.notifications?.publish(
      orgId,
      job.createdById,
      "applicationReceived",
      result.id,
    );
    this.eventsService?.emit({
      type: "APPLICATIONS_CHANGED",
      organizationId: orgId,
      data: { applicationId: result.id, jobId: result.jobId },
    });
    await this.aiScoringService?.maybeAutoEnqueueOnApply(orgId, result.id);
    this.eventsService?.emit({
      type: "CANDIDATES_CHANGED",
      organizationId: orgId,
      data: { candidateId: result.candidate?.id },
    });
    this.eventsService?.emit({
      type: "ACTIVITIES_CHANGED",
      organizationId: orgId,
      data: { candidateId: result.candidate?.id, applicationId: result.id },
    });
    this.eventsService?.emit({
      type: "SOURCING_CHANGED",
      organizationId: orgId,
      data: { jobId: job.id },
    });

    const targetCandidateName =
      result.candidateName || result.candidate?.name || "Candidate";
    const targetJobTitle = job.title || result.job?.title || "Job";
    try {
      await this.auditLog?.logOrg(
        orgId,
        isRecruiterMode ? (currentUser?.id ?? null) : null,
        AUDIT_ACTIONS.APPLICATION_CREATED,
        AUDIT_RESOURCES.APPLICATION,
        {
          jobId: result.jobId,
          candidateId: result.candidate?.id,
          stage: result.stage,
          sourceChannel,
          mode: isRecruiterMode ? "RECRUITER" : "PUBLIC",
        },
        undefined,
        {
          targetId: result.id,
          targetLabel: `${targetCandidateName} — ${targetJobTitle}`,
        },
      );
    } catch {
      // Fail-open audit logging
    }
  }
}
