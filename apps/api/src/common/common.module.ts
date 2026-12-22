import { Module } from "@nestjs/common";
import { WebhookModule } from "./webhook/webhook.module";
import { MinioModule } from "../minio/minio.module";

import { EncryptionService } from "./encryption.service";
import { CaptchaService } from "./captcha.service";
import { AbuseGuardService } from "./abuse-guard.service";
import { OrganizationsAuditLogService } from "../organizations/services/organizations-audit-log.service";

@Module({
  imports: [WebhookModule, MinioModule],
  providers: [
    EncryptionService,
    CaptchaService,
    AbuseGuardService,
    OrganizationsAuditLogService,
  ],
  exports: [
    WebhookModule,
    EncryptionService,
    CaptchaService,
    AbuseGuardService,
    OrganizationsAuditLogService,
  ],
})
export class CommonModule {}
