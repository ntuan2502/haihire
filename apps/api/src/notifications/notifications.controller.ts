import {
  Body,
  Controller,
  Get,
  Inject,
  Optional,
  Put,
  Patch,
  Param,
  ParseUUIDPipe,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import {
  listNotificationsQuerySchema,
  notificationPreferencesSchema,
  type ListNotificationsQuery,
  type NotificationPreferences,
} from "@haihire/shared";
import { PermissionResolverService } from "../auth/permission-resolver.service";
import { DtoPipe } from "../common/dto-validation.pipe";
import { EventsService } from "../events/events.service";
import { ActiveTenantGuard } from "../common/guards/active-tenant.guard";
import { PrismaService } from "../prisma/prisma.service";
import {
  NotificationsInboxService,
  type NotificationActor,
} from "./notifications-inbox.service";

type NotificationRequest = {
  user: NotificationActor;
};

@Controller("notifications")
@UseGuards(JwtAuthGuard, ActiveTenantGuard)
export class NotificationsController {
  private readonly inbox: NotificationsInboxService;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PermissionResolverService)
    private readonly permissions: PermissionResolverService,
    @Optional()
    @Inject(EventsService)
    private readonly events?: EventsService,
    @Optional()
    @Inject(NotificationsInboxService)
    inboxService?: NotificationsInboxService,
  ) {
    this.inbox =
      inboxService ??
      new NotificationsInboxService(this.prisma, this.permissions, this.events);
  }

  @Get()
  list(
    @Request() { user }: NotificationRequest,
    @Query(DtoPipe(listNotificationsQuerySchema))
    query: ListNotificationsQuery = {},
  ) {
    return this.inbox.list(user, query);
  }

  @Patch("read")
  readAll(@Request() { user }: NotificationRequest) {
    return this.inbox.markReadState(user, true);
  }

  @Patch(":id/read")
  readOne(
    @Request() { user }: NotificationRequest,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.inbox.markReadState(user, true, id);
  }

  @Patch(":id/unread")
  unreadOne(
    @Request() { user }: NotificationRequest,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.inbox.markReadState(user, false, id);
  }

  @Get("preferences")
  getPreferences(@Request() { user }: NotificationRequest) {
    return this.inbox.getPreferences(user);
  }

  @Put("preferences")
  updatePreferences(
    @Request() { user }: NotificationRequest,
    @Body(DtoPipe(notificationPreferencesSchema)) body: NotificationPreferences,
  ) {
    return this.inbox.updatePreferences(user, body);
  }
}
