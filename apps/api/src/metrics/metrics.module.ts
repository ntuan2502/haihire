import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { ApplicationsModule } from "../applications/applications.module";
import { EmailModule } from "../email/email.module";
import { AI_SCORING_QUEUE } from "../ai/ai-scoring.service";
import { AI_SCORING_DLQ_NAME } from "../ai/ai-scoring.processor";
import {
  AUDIT_LOG_RETENTION_DLQ,
  AUDIT_LOG_RETENTION_QUEUE,
} from "../organizations/audit-log-retention.processor";
import {
  OUTBOX_RELAY_DLQ,
  OUTBOX_RELAY_QUEUE,
} from "../events/outbox-relay.processor";
import {
  PERMANENT_PURGE_DLQ,
  PERMANENT_PURGE_QUEUE,
} from "../trash/permanent-purge.processor";
import { MetricsService } from "./metrics.service";

@Module({
  imports: [
    ApplicationsModule,
    EmailModule,
    BullModule.registerQueue(
      { name: AI_SCORING_QUEUE },
      { name: AI_SCORING_DLQ_NAME },
      { name: AUDIT_LOG_RETENTION_QUEUE },
      { name: AUDIT_LOG_RETENTION_DLQ },
      { name: OUTBOX_RELAY_QUEUE },
      { name: OUTBOX_RELAY_DLQ },
      { name: PERMANENT_PURGE_QUEUE },
      { name: PERMANENT_PURGE_DLQ },
    ),
  ],
  providers: [MetricsService],
  exports: [MetricsService],
})
export class MetricsModule {}
