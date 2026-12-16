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
import { RolesGuard } from "../auth/roles.guard";
import {
  RequireAnyPermission,
  RequirePermission,
} from "../auth/require-permission.decorator";
import { PermissionResolverService } from "../auth/permission-resolver.service";
import {
  resolveWorkspaceReadScope,
  type WorkspacePermissionUser,
} from "../auth/workspace-permission.util";
import {
  APP_ERROR_CODES,
  createInterviewSchema,
  resendInterviewInvitationSchema,
  submitScorecardSchema,
  updateInterviewSchema,
  type CreateInterviewSchema,
  type ResendInterviewInvitationSchema,
  type SubmitScorecardSchema,
  type UpdateInterviewSchema,
} from "@haihire/shared";
import { InterviewsService } from "./interviews.service";
import { AppForbiddenException } from "../common/app-exception";
import { DtoPipe } from "../common/dto-validation.pipe";
import {
  interviewsListQuerySchema,
  type InterviewsListQuerySchema,
} from "../common/query-schemas";
import { ActiveTenantGuard } from "../common/guards/active-tenant.guard";
import { TenantGuard } from "../common/guards/tenant.guard";

@Controller("interviews")
@UseGuards(AuthGuard("jwt"), ActiveTenantGuard, TenantGuard, RolesGuard)
export class InterviewsController {
  constructor(
    @Inject(InterviewsService)
    private readonly interviewsService: InterviewsService,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissionResolver?: PermissionResolverService,
  ) {}

  private async resolveScopedInterviewerId(
    user: WorkspacePermissionUser | undefined,
    fallbackOrgId?: string | null,
  ): Promise<string | undefined> {
    const readScope = await resolveWorkspaceReadScope(
      this.permissionResolver,
      user,
      fallbackOrgId,
    );
    if (readScope.canViewAllInterviews) {
      return undefined;
    }
    if (!user?.id) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: user identity required for scoped interview access.",
      );
    }
    return user.id;
  }

  @Get()
  @RequireAnyPermission("interview:view", "interview:view_own")
  async listPaginated(
    @Request() req: { user?: WorkspacePermissionUser },
    @Query(DtoPipe(interviewsListQuerySchema))
    query?: InterviewsListQuerySchema,
  ) {
    const scopedInterviewerId = await this.resolveScopedInterviewerId(
      req?.user,
      query?.organizationId,
    );
    const interviewerUserId =
      scopedInterviewerId ??
      (query?.mine && req?.user?.id ? req.user.id : undefined);
    return this.interviewsService.listPaginated({
      organizationId: query?.organizationId,
      jobId: query?.jobId,
      applicationId: query?.applicationId,
      startDate: query?.startDate,
      endDate: query?.endDate,
      page: query?.page,
      limit: query?.limit,
      search: query?.search,
      tab: query?.tab,
      sortBy: query?.sortBy,
      tenantOrgId: req?.user?.organizationId,
      ...(interviewerUserId ? { interviewerUserId } : {}),
    });
  }

  @Get(":id")
  @RequireAnyPermission("interview:view", "interview:view_own")
  async findOne(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request() req: { user?: WorkspacePermissionUser },
  ) {
    const interviewerUserId = await this.resolveScopedInterviewerId(req?.user);
    return interviewerUserId
      ? this.interviewsService.findOne(
          id,
          req?.user?.organizationId,
          interviewerUserId,
        )
      : this.interviewsService.findOne(id, req?.user?.organizationId);
  }

  @Post()
  @RequirePermission("interview:create")
  create(
    @Body(DtoPipe(createInterviewSchema)) dto: CreateInterviewSchema,
    @Request() req?: { user?: { id?: string; organizationId?: string | null } },
  ) {
    return this.interviewsService.create(
      dto,
      req?.user?.organizationId,
      req?.user?.id,
    );
  }

  @Patch(":id/scorecard")
  @RequirePermission("interview:scorecard_submit")
  submitScorecard(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(DtoPipe(submitScorecardSchema)) dto: SubmitScorecardSchema,
    @Request()
    req?: {
      user?: {
        id?: string;
        name?: string;
        email?: string;
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    const actor =
      req?.user?.id || req?.user?.name || req?.user?.role
        ? {
            id: req.user.id,
            name: req.user.name || req.user.email,
            role: req.user.role,
          }
        : undefined;
    if (actor) {
      return this.interviewsService.update(
        id,
        { scorecard: dto.scorecard },
        req?.user?.organizationId,
        actor,
      );
    }
    return this.interviewsService.update(
      id,
      { scorecard: dto.scorecard },
      req?.user?.organizationId,
    );
  }

  @Patch(":id")
  @RequirePermission("interview:update")
  update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(DtoPipe(updateInterviewSchema)) dto: UpdateInterviewSchema,
    @Request()
    req?: {
      user?: {
        id?: string;
        name?: string;
        email?: string;
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    const actor =
      req?.user?.id || req?.user?.name || req?.user?.role
        ? {
            id: req.user.id,
            name: req.user.name || req.user.email,
            role: req.user.role,
          }
        : undefined;
    if (actor) {
      return this.interviewsService.update(
        id,
        dto,
        req?.user?.organizationId,
        actor,
      );
    }
    return this.interviewsService.update(id, dto, req?.user?.organizationId);
  }

  @Post(":id/resend-invitation")
  @RequirePermission("interview:update")
  resendInvitation(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(DtoPipe(resendInterviewInvitationSchema))
    dto: ResendInterviewInvitationSchema,
    @Request()
    req?: {
      user?: {
        id?: string;
        name?: string;
        email?: string;
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    const actor =
      req?.user?.id || req?.user?.name || req?.user?.role
        ? {
            id: req.user.id,
            name: req.user.name || req.user.email,
            role: req.user.role,
          }
        : undefined;
    return this.interviewsService.resendInvitation(
      id,
      dto,
      req?.user?.organizationId,
      actor,
    );
  }

  @Delete(":id")
  @RequirePermission("interview:delete")
  remove(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request() req?: { user?: { id?: string; organizationId?: string | null } },
  ) {
    return this.interviewsService.remove(
      id,
      req?.user?.organizationId,
      req?.user?.id,
    );
  }
}
