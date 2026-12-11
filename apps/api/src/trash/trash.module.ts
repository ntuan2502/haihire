import { Module } from "@nestjs/common";
import { ActivitiesModule } from "../activities/activities.module";
import { CommonModule } from "../common/common.module";
import { EventsModule } from "../events/events.module";
import { PrismaModule } from "../prisma/prisma.module";
import { TrashController } from "./trash.controller";
import { TrashService } from "./trash.service";

@Module({
  imports: [PrismaModule, CommonModule, EventsModule, ActivitiesModule],
  controllers: [TrashController],
  providers: [TrashService],
  exports: [TrashService],
})
export class TrashModule {}
