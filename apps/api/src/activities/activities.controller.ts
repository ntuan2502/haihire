import {
  Body,
  Controller,
  Get,
  Inject,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { APP_ERROR_CODES } from "@haihire/shared";
import { DtoPipe } from "../common/dto-validation.pipe";
import { AppForbiddenException } from "../common/app-exception";
import {
  activitiesQuerySchema,
  type ActivitiesQuerySchema,
} from "../common/query-schemas";
import { ActivitiesService } from "./activities.service";
import { CreateActivityRecordDto } from "./dto/create-activity-record.dto";
import { ActiveTenantGuard } from "../common/guards/active-tenant.guard";
import { TenantGuard } from "../common/guards/tenant.guard";
import { RolesGuard } from "../auth/roles.guard";
import {
  RequireAnyPermission,
  RequirePermission,
} from "../auth/require-permission.decorator";
import { PermissionResolverService } from "../auth/permission-resolver.service";
import {
  resolveUserWorkspacePermission,
  type WorkspacePermissionUser,
} from "../auth/workspace-permission.util";

@Controller("activities")
@UseGuards(AuthGuard("jwt"), ActiveTenantGuard, TenantGuard, RolesGuard)
export class ActivitiesController {
  constructor(
    @Inject(ActivitiesService)
    private readonly activitiesService: ActivitiesService,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissionResolver?: PermissionResolverService,
  ) {}

  @Get("candidate/:candidateId")
  @RequirePermission("candidate:view")
  findByCandidate(
    @Param("candidateId", new ParseUUIDPipe()) candidateId: string,
    @Request() req: { user?: { organizationId?: string | null } },
    @Query(DtoPipe(activitiesQuerySchema)) query?: ActivitiesQuerySchema,
  ) {
    return this.activitiesService.findByCandidate(
      candidateId,
      query?.organizationId,
      {
        page: query?.page,
        limit: query?.limit,
      },
      req?.user?.organizationId,
    );
  }

  @Get("application/:applicationId")
  @RequireAnyPermission("application:view", "application:view_assigned")
  async findByApplication(
    @Param("applicationId", new ParseUUIDPipe()) applicationId: string,
    @Request() req: { user?: WorkspacePermissionUser },
    @Query(DtoPipe(activitiesQuerySchema)) query?: ActivitiesQuerySchema,
  ) {
    const canViewAllApplications = await resolveUserWorkspacePermission(
      this.permissionResolver,
      req?.user,
      "application:view",
      query?.organizationId,
    );
    if (!canViewAllApplications && !req?.user?.id) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: user identity required for scoped application timeline.",
      );
    }
    return canViewAllApplications
      ? this.activitiesService.findByApplication(
          applicationId,
          query?.organizationId,
          {
            page: query?.page,
            limit: query?.limit,
          },
          req?.user?.organizationId,
        )
      : this.activitiesService.findByApplication(
          applicationId,
          query?.organizationId,
          {
            page: query?.page,
            limit: query?.limit,
          },
          req?.user?.organizationId,
          req?.user?.id,
        );
  }

  @Post()
  @RequirePermission("candidate:update")
  create(
    @Body(DtoPipe(CreateActivityRecordDto)) dto: CreateActivityRecordDto,
    @Request()
    req: {
      user: {
        id: string;
        name: string;
        role?: string;
        organizationId?: string | null;
      };
    },
  ) {
    return this.activitiesService.createActivity(
      {
        ...dto,
        organizationId: req.user.organizationId || "",
        actorId: req.user.id,
        actorName: req.user.name || "System User",
        actorRole: req.user.role || "MEMBER",
      },
      { verifyTargets: true },
    );
  }
}
