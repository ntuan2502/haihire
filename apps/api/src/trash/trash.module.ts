import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { ActivitiesModule } from "../activities/activities.module";
import { ORPHAN_CLEANUP_QUEUE } from "../applications/orphan-cleanup.processor";
import { CommonModule } from "../common/common.module";
import { EventsModule } from "../events/events.module";
import { MinioModule } from "../minio/minio.module";
import { PrismaModule } from "../prisma/prisma.module";
import {
  PERMANENT_PURGE_DLQ,
  PERMANENT_PURGE_QUEUE,
  PermanentPurgeProcessor,
} from "./permanent-purge.processor";
import { TrashController } from "./trash.controller";
import { TrashPurgeService } from "./trash-purge.service";
import { TrashService } from "./trash.service";

@Module({
  imports: [
    PrismaModule,
    CommonModule,
    EventsModule,
    ActivitiesModule,
    MinioModule,
    BullModule.registerQueue(
      { name: PERMANENT_PURGE_QUEUE },
      { name: PERMANENT_PURGE_DLQ },
      { name: ORPHAN_CLEANUP_QUEUE },
    ),
  ],
  controllers: [TrashController],
  providers: [TrashService, TrashPurgeService, PermanentPurgeProcessor],
  exports: [TrashService, TrashPurgeService],
})
export class TrashModule {}
