import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { ActivitiesModule } from "../activities/activities.module";
import { CommonModule } from "../common/common.module";
import { EventsModule } from "../events/events.module";
import { MinioModule } from "../minio/minio.module";
import { AiGatewayService } from "./ai-gateway.service";
import { AiGenerationService } from "./ai-generation.service";
import {
  AI_SCORING_DLQ_NAME,
  AiScoringProcessor,
} from "./ai-scoring.processor";
import { AI_SCORING_QUEUE, AiScoringService } from "./ai-scoring.service";
import { AiSettingsController } from "./ai-settings.controller";
import { AiSettingsService } from "./ai-settings.service";

@Module({
  imports: [
    CommonModule,
    MinioModule,
    EventsModule,
    ActivitiesModule,
    BullModule.registerQueue(
      { name: AI_SCORING_QUEUE },
      { name: AI_SCORING_DLQ_NAME },
    ),
  ],
  controllers: [AiSettingsController],
  providers: [
    AiGatewayService,
    AiSettingsService,
    AiGenerationService,
    AiScoringService,
    AiScoringProcessor,
  ],
  exports: [
    AiGatewayService,
    AiSettingsService,
    AiGenerationService,
    AiScoringService,
    BullModule,
  ],
})
export class AiModule {}
