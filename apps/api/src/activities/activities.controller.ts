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
import {
  APP_ERROR_CODES,
  APPLICATION_TIMELINE_ACTIONS,
  AUDIT_ACTIONS,
  AUDIT_RESOURCES,
  CANDIDATE_TIMELINE_ACTIONS,
} from "@haihire/shared";
import { DtoPipe } from "../common/dto-validation.pipe";
import {
  AppBadRequestException,
  AppForbiddenException,
} from "../common/app-exception";

const RESERVED_TIMELINE_ACTIONS = new Set<string>([
  ...CANDIDATE_TIMELINE_ACTIONS,
  ...APPLICATION_TIMELINE_ACTIONS,
]);
import {
  activitiesQuerySchema,
  type ActivitiesQuerySchema,
} from "../common/query-schemas";
import { ActivitiesService } from "./activities.service";
import { CreateActivityRecordDto } from "./dto/create-activity-record.dto";
import { EventsService } from "../events/events.service";
import { OrganizationsAuditLogService } from "../organizations/services/organizations-audit-log.service";
import { ActiveTenantGuard } from "../common/guards/active-tenant.guard";
import { TenantGuard } from "../common/guards/tenant.guard";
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

@Controller("activities")
@UseGuards(AuthGuard("jwt"), ActiveTenantGuard, TenantGuard, RolesGuard)
export class ActivitiesController {
  constructor(
    @Inject(ActivitiesService)
    private readonly activitiesService: ActivitiesService,
    @Optional()
    @Inject(PermissionResolverService)
    private readonly permissionResolver?: PermissionResolverService,
    @Optional()
    @Inject(EventsService)
    private readonly eventsService?: EventsService,
    @Optional()
    @Inject(OrganizationsAuditLogService)
    private readonly auditLog?: OrganizationsAuditLogService,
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
    const readScope = await resolveWorkspaceReadScope(
      this.permissionResolver,
      req?.user,
      query?.organizationId,
    );
    if (!readScope.canViewAllApplications && !req?.user?.id) {
      throw new AppForbiddenException(
        APP_ERROR_CODES.FORBIDDEN,
        "Access denied: user identity required for scoped application timeline.",
      );
    }
    return readScope.canViewAllApplications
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
  async create(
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
    const orgId = req.user.organizationId || "";
    const metaObj =
      dto.metadata && typeof dto.metadata === "object"
        ? (dto.metadata as Record<string, unknown>)
        : null;
    const requestedAction = String(
      metaObj?.action ?? metaObj?.subType ?? "",
    ).trim();
    if (requestedAction && RESERVED_TIMELINE_ACTIONS.has(requestedAction)) {
      throw new AppBadRequestException(
        APP_ERROR_CODES.VALIDATION_ERROR,
        `Reserved server-owned activity action '${requestedAction}' cannot be submitted directly.`,
      );
    }
    const created = await this.activitiesService.createActivity(
      {
        ...dto,
        organizationId: orgId,
        actorId: req.user.id,
        actorName: req.user.name || "System User",
        actorRole: req.user.role || "MEMBER",
      },
      { verifyTargets: true },
    );
    if (orgId) {
      this.eventsService?.emit({
        type: "ACTIVITIES_CHANGED",
        organizationId: orgId,
        data: {
          candidateId: dto.candidateId,
          applicationId: dto.applicationId ?? undefined,
        },
      });
      if (dto.type === "NOTE_ADDED") {
        try {
          await this.auditLog?.logOrg(
            orgId,
            req.user.id,
            dto.applicationId
              ? AUDIT_ACTIONS.APPLICATION_NOTE_CREATED
              : AUDIT_ACTIONS.CANDIDATE_NOTE_CREATED,
            dto.applicationId
              ? AUDIT_RESOURCES.APPLICATION
              : AUDIT_RESOURCES.CANDIDATE,
            { activityId: created.id, activityType: dto.type },
            undefined,
            {
              targetId: dto.applicationId || dto.candidateId,
              targetLabel: dto.title,
            },
          );
        } catch {
          // Fail-open audit logging
        }
      }
    }
    return created;
  }
}
