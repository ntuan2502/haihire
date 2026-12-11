import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { Throttle } from "@nestjs/throttler";
import { AiGenerationService } from "../ai/ai-generation.service";
import { AppForbiddenException } from "../common/app-exception";
import { OptionalJwtAuthGuard } from "../auth/optional-jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import {
  RequireAnyPermission,
  RequirePermission,
} from "../auth/require-permission.decorator";
import { JobsService } from "./jobs.service";
import { DtoPipe } from "../common/dto-validation.pipe";
import {
  jobsListQuerySchema,
  jobsPublicQuerySchema,
  type JobsListQuerySchema,
  type JobsPublicQuerySchema,
} from "../common/query-schemas";
import { ActiveTenantGuard } from "../common/guards/active-tenant.guard";
import { TenantGuard } from "../common/guards/tenant.guard";
import {
  APP_ERROR_CODES,
  hasPermission,
  Role,
  createJobSchema,
  generateScoringCriteriaSchema,
  generateScreeningQuestionsSchema,
  updateJobSchema,
  upsertPipelineStagesSchema,
  type CreateJobSchema,
  type GenerateScoringCriteriaInput,
  type GenerateScreeningQuestionsInput,
  type Permission,
  type UpdateJobSchema,
  type UpsertPipelineStagesSchema,
} from "@haihire/shared";
import { PermissionResolverService } from "../auth/permission-resolver.service";

@Controller("jobs")
export class JobsController {
  constructor(
    @Inject(JobsService)
    private readonly jobsService: JobsService,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissionResolver?: PermissionResolverService,
    @Optional()
    @Inject(AiGenerationService)
    private readonly aiGenerationService?: AiGenerationService,
  ) {}

  private async hasWorkspacePermission(
    user:
      | {
          role?: string;
          isOwner?: boolean;
          organizationId?: string | null;
        }
      | undefined,
    permission: Permission,
  ): Promise<boolean> {
    if (!user?.organizationId) return false;
    if (user.isOwner) return true;
    return this.permissionResolver
      ? this.permissionResolver.resolvePermission(
          user.organizationId,
          user.role as Role,
          permission,
        )
      : hasPermission(user.role || "", permission);
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard, TenantGuard)
  async listPaginated(
    @Request()
    req: {
      user?: {
        id?: string;
        role?: string;
        isOwner?: boolean;
        organizationId?: string | null;
      };
    },
    @Query(DtoPipe(jobsListQuerySchema)) query?: JobsListQuerySchema,
  ) {
    const tenantOrgId = req?.user?.organizationId;
    const isWorkspaceQuery =
      Boolean(tenantOrgId) &&
      !query?.organizationSlug &&
      (!query?.organizationId || query.organizationId === tenantOrgId);

    let includeApplications = false;
    let assignedInterviewerId: string | undefined;
    if (isWorkspaceQuery) {
      const canViewJobs = await this.hasWorkspacePermission(
        req?.user,
        "job:view",
      );
      if (!canViewJobs) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.FORBIDDEN,
          "Insufficient permissions to view organization jobs.",
        );
      }
      const canViewAllApps = await this.hasWorkspacePermission(
        req?.user,
        "application:view",
      );
      const canViewAssignedApps =
        !canViewAllApps &&
        Boolean(req?.user?.id) &&
        (await this.hasWorkspacePermission(
          req?.user,
          "application:view_assigned",
        ));
      includeApplications = canViewAllApps || canViewAssignedApps;
      assignedInterviewerId = canViewAssignedApps ? req?.user?.id : undefined;
    }

    return this.jobsService.listPaginated({
      status: query?.status,
      department: query?.department,
      search: query?.search,
      type: query?.type,
      experienceLevel: query?.experienceLevel,
      workplace: query?.workplace,
      sortBy: query?.sortBy,
      sortOrder: query?.sortOrder,
      organizationId: query?.organizationId,
      organizationSlug: query?.organizationSlug || undefined,
      page: query?.page,
      limit: query?.limit,
      tenantOrgId,
      includeApplications,
      assignedInterviewerId,
    });
  }

  @Get("public")
  findPublic(
    @Query(DtoPipe(jobsPublicQuerySchema)) query?: JobsPublicQuerySchema,
  ) {
    return this.jobsService.listPaginated({
      status: "PUBLISHED",
      page: query?.page,
      limit: query?.limit,
    });
  }

  @Get("careers/:orgSlug/:jobSlug")
  findBySlug(
    @Param("orgSlug") orgSlug: string,
    @Param("jobSlug") jobSlug: string,
  ) {
    return this.jobsService.findBySlug(orgSlug, jobSlug);
  }

  @Get(":id")
  @UseGuards(OptionalJwtAuthGuard, TenantGuard)
  async findOne(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request()
    req?: {
      user?: {
        id?: string;
        role?: string;
        isOwner?: boolean;
        organizationId?: string | null;
      };
    },
  ) {
    const tenantOrgId = req?.user?.organizationId;
    const user = req?.user;
    if (tenantOrgId) {
      const canViewJobs = await this.hasWorkspacePermission(user, "job:view");
      if (!canViewJobs) {
        throw new AppForbiddenException(
          APP_ERROR_CODES.FORBIDDEN,
          "Insufficient permissions to view organization jobs.",
        );
      }
    }
    const canViewAllApps = tenantOrgId
      ? await this.hasWorkspacePermission(user, "application:view")
      : false;
    const canViewAssignedApps =
      Boolean(tenantOrgId && user?.id) &&
      !canViewAllApps &&
      (await this.hasWorkspacePermission(user, "application:view_assigned"));
    const includeApplications = canViewAllApps || canViewAssignedApps;
    const assignedInterviewerId = canViewAssignedApps ? user?.id : undefined;
    const canViewAllInterviews = tenantOrgId
      ? await this.hasWorkspacePermission(user, "interview:view")
      : false;
    const interviewerFilterId =
      tenantOrgId && !canViewAllInterviews
        ? (user?.id ?? "__none__")
        : undefined;
    const includeSourcing = tenantOrgId
      ? await this.hasWorkspacePermission(user, "sourcing:view")
      : false;
    const fullAccess = tenantOrgId
      ? await this.hasWorkspacePermission(user, "candidate:view")
      : false;
    return this.jobsService.findOne(
      id,
      tenantOrgId,
      !tenantOrgId,
      Boolean(fullAccess),
      Boolean(includeApplications),
      Boolean(includeSourcing),
      assignedInterviewerId,
      interviewerFilterId,
    );
  }

  @Post("screening-questions/generate")
  @UseGuards(AuthGuard("jwt"), TenantGuard, ActiveTenantGuard, RolesGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @RequireAnyPermission("job:create", "job:update")
  generateScreeningQuestions(
    @Body(DtoPipe(generateScreeningQuestionsSchema))
    dto: GenerateScreeningQuestionsInput,
    @Request() req?: { user?: { organizationId?: string | null } },
  ) {
    const orgId = req?.user?.organizationId;
    if (!orgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Active organization context is required.",
      );
    }
    if (!this.aiGenerationService) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.AI_NOT_CONFIGURED,
        "AI generation service is unavailable.",
      );
    }
    return this.aiGenerationService.generateScreeningQuestions(orgId, dto);
  }

  @Post("generate-scoring-criteria")
  @UseGuards(AuthGuard("jwt"), TenantGuard, ActiveTenantGuard, RolesGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @RequireAnyPermission("job:create", "job:update")
  generateScoringCriteria(
    @Body(DtoPipe(generateScoringCriteriaSchema))
    dto: GenerateScoringCriteriaInput,
    @Request() req?: { user?: { organizationId?: string | null } },
  ) {
    const orgId = req?.user?.organizationId;
    if (!orgId) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Active organization context is required.",
      );
    }
    if (!this.aiGenerationService) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.AI_NOT_CONFIGURED,
        "AI generation service is unavailable.",
      );
    }
    return this.aiGenerationService.generateScoringCriteria(orgId, dto);
  }

  @Post()
  @UseGuards(AuthGuard("jwt"), TenantGuard, ActiveTenantGuard, RolesGuard)
  @RequirePermission("job:create")
  create(
    @Body(DtoPipe(createJobSchema)) dto: CreateJobSchema,
    @Request() req?: { user?: { id?: string; organizationId?: string | null } },
  ) {
    return this.jobsService.create(
      dto,
      req?.user?.organizationId,
      req?.user?.id,
    );
  }

  @Patch(":id")
  @UseGuards(AuthGuard("jwt"), TenantGuard, ActiveTenantGuard, RolesGuard)
  @RequirePermission("job:update")
  update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(DtoPipe(updateJobSchema)) dto: UpdateJobSchema,
    @Request() req?: { user?: { id?: string; organizationId?: string | null } },
  ) {
    return this.jobsService.update(
      id,
      dto,
      req?.user?.organizationId,
      req?.user?.id,
    );
  }

  @Delete(":id")
  @UseGuards(AuthGuard("jwt"), TenantGuard, ActiveTenantGuard, RolesGuard)
  @RequirePermission("job:delete")
  remove(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request() req?: { user?: { id?: string; organizationId?: string | null } },
  ) {
    return this.jobsService.remove(
      id,
      req?.user?.organizationId,
      req?.user?.id,
    );
  }

  @Get(":id/stages")
  @UseGuards(AuthGuard("jwt"), TenantGuard, ActiveTenantGuard, RolesGuard)
  @RequirePermission("job:view")
  getPipelineStages(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request() req?: { user?: { organizationId?: string | null } },
  ) {
    return this.jobsService.getPipelineStages(id, req?.user?.organizationId);
  }

  @Patch(":id/stages")
  @UseGuards(AuthGuard("jwt"), TenantGuard, ActiveTenantGuard, RolesGuard)
  @RequirePermission("job:update")
  updatePipelineStages(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(DtoPipe(upsertPipelineStagesSchema)) dto: UpsertPipelineStagesSchema,
    @Request() req?: { user?: { organizationId?: string | null } },
  ) {
    return this.jobsService.updatePipelineStages(
      id,
      dto,
      req?.user?.organizationId,
    );
  }
}
