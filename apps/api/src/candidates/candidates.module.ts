import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { CommonModule } from "../common/common.module";
import { MinioModule } from "../minio/minio.module";
import { ActivitiesModule } from "../activities/activities.module";

import { CandidatesController } from "./candidates.controller";
import { CandidatesService } from "./candidates.service";
import {
  CandidatesCrudService,
  CandidatesDocumentsService,
  CandidatesImportService,
  CandidatesNotesService,
  CandidatesProfileService,
} from "./services";

@Module({
  imports: [CommonModule, MinioModule, ActivitiesModule, AiModule],
  controllers: [CandidatesController],
  providers: [
    CandidatesService,
    CandidatesCrudService,
    CandidatesDocumentsService,
    CandidatesProfileService,
    CandidatesNotesService,
    CandidatesImportService,
  ],
  exports: [
    CandidatesService,
    CandidatesCrudService,
    CandidatesDocumentsService,
    CandidatesProfileService,
    CandidatesNotesService,
    CandidatesImportService,
  ],
})
export class CandidatesModule {}
