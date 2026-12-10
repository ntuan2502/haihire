import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { trashQuerySchema, type TrashQuerySchema } from "@haihire/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { DtoPipe } from "../common/dto-validation.pipe";
import { ActiveTenantGuard } from "../common/guards/active-tenant.guard";
import { TrashService } from "./trash.service";

@Controller("trash")
@UseGuards(JwtAuthGuard, ActiveTenantGuard)
export class TrashController {
  constructor(
    @Inject(TrashService)
    private readonly trashService: TrashService,
  ) {}

  @Get()
  listTrash(
    @Request()
    req: {
      user: {
        organizationId: string;
        role: string;
        isOwner?: boolean;
      };
    },
    @Query(DtoPipe(trashQuerySchema)) query: TrashQuerySchema,
  ) {
    return this.trashService.listTrash(
      req.user.organizationId,
      req.user.role,
      Boolean(req.user.isOwner),
      query.type,
      query.page,
      query.limit,
    );
  }

  @Post(":entityType/:id/restore")
  @HttpCode(HttpStatus.OK)
  restoreItem(
    @Request()
    req: {
      user: {
        id: string;
        name?: string;
        organizationId: string;
        role: string;
        isOwner?: boolean;
      };
    },
    @Param("entityType") entityType: string,
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
  ) {
    return this.trashService.restoreItem(
      req.user.organizationId,
      req.user.id,
      req.user.role,
      Boolean(req.user.isOwner),
      entityType,
      id,
      req.user.name,
    );
  }
}
