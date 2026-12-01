import { Global, Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { AuthModule } from "../auth/auth.module";
import { EventsController } from "./events.controller";
import { EventsService } from "./events.service";
import {
  OUTBOX_RELAY_DLQ,
  OUTBOX_RELAY_QUEUE,
  OutboxRelayProcessor,
} from "./outbox-relay.processor";

@Global()
@Module({
  imports: [
    AuthModule,
    BullModule.registerQueue(
      { name: OUTBOX_RELAY_QUEUE },
      { name: OUTBOX_RELAY_DLQ },
    ),
  ],
  controllers: [EventsController],
  providers: [EventsService, OutboxRelayProcessor],
  exports: [EventsService],
})
export class EventsModule {}
