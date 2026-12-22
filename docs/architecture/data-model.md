# Data Model & Database Schema

HaiHire uses **PostgreSQL 19.0** managed through **Prisma `7`** with the native `@prisma/adapter-pg` driver adapter (`pg.Pool`) configured via [apps/api/prisma.config.ts](../../apps/api/prisma.config.ts) and [apps/api/src/prisma/schema.prisma](../../apps/api/src/prisma/schema.prisma).

- **Models:** `35`
- **Enums:** `26`
- **Soft-Delete Models (`deletedAt`, `deletedById`):** `Organization`, `Job`, `Candidate`, `Application`, `TrackingLink`, `Interview` (`6` models, 30-day self-service recovery window)
- **PostgreSQL RLS:** `30` tenant-scoped tables enforced via `FORCE ROW LEVEL SECURITY` (`haihire_rls_user`, including `organization_member` and `platform_audit_log`) and `AsyncLocalStorage` transaction context
- **Transaction Engine:** `AsyncLocalStorage`-backed `runInTransaction` / `PrismaService.transaction` (`apps/api/src/prisma/prisma.service.ts`)

---

## 1. Entity Relationship Overview

```text
Organization (tenant root, ownerId -> User, deletedAt?, deletedById?)
 ├── OrganizationMember (organizationId, userId, role, lastAccessedAt?)
 ├── OrganizationRolePermission (organizationId, role, permission, granted)
 ├── InviteLink (organizationId, token, role, status, invitedEmail?)
 │    └── InviteLinkUsage (organizationId, inviteLinkId, userId?, userEmailSnapshot, usedAt)
 ├── OrganizationAuditLog (organizationId, actorId, action, resource)
 ├── StoredFile (organizationId, objectKey, bucket, mimeType, sizeBytes)
 ├── OutboxEvent (organizationId, eventType, aggregateType, aggregateId, status)
 ├── NotificationPreference (organizationId, userId, applicationWebsite, interviewWebsite, ...)
 ├── Notification (organizationId, userId, kind, resourceId, metadata?, readAt?)
 ├── OrganizationAiSetting (organizationId unique, isEnabled, autoScoreApplications, defaultRouteMode)
 ├── OrganizationAiConnection (organizationId, provider, defaultModelId, encryptedApiKey, lastStatus)
 ├── OrganizationAiFeatureRoute (organizationId, feature, isEnabled, mode, targets)
 ├── Job (organizationId, deletedAt, deletedById?, status, salaryMin?, salaryMax?, salaryCurrency?, salaryPeriod?, salaryNegotiable)
 │    ├── PipelineStage (organizationId, jobId?, name, category, orderIndex)
 │    ├── TrackingLink (organizationId, jobId?, token, deletedAt, deletedById?)
 │    │    └── TrackingClick (organizationId, trackingLinkId, referrerDomain, ipHash)
 │    └── Application (organizationId, candidateId, jobId, deletedAt?, deletedById?, stage, stageId?, resumeFileId?, trackingLinkId?)
 │         ├── Interview (organizationId, applicationId, interviewerId?, scheduledAt, type, format, scorecard, deletedAt?, deletedById?)
 │         ├── ApplicationNote (organizationId, applicationId, authorId)
 │         ├── ApplicationAiEvaluation (organizationId, applicationId unique, status, overallScore?, provider?, modelId?)
 │         ├── EmailLog (scope, organizationId?, candidateId?, applicationId?)
 │         └── ActivityLog (organizationId, candidateId, applicationId?)
 ├── Candidate (organizationId, resumeFileId?, deletedAt, deletedById?)
 │    ├── CandidateDocument (candidateId, organizationId, storedFileId?, url)
 │    ├── CandidateNote (organizationId, candidateId, authorId)
 │    ├── EmailLog
 │    └── ActivityLog
 ├── EmailTemplate (organizationId, type, isSystem)
 ├── EmailFlowConfig (organizationId, flowKey, templateId?)
 ├── EmailSetting (organizationId unique, encrypted credentials)
 └── OrganizationWebhookSetting (organizationId, eventType, provider)

PlatformAuditLog (standalone platform-level audit trail)
User (email unique, emailVerifiedAt?, tokenVersion, avatarSource, preferredLanguage?, preferredTimezone?)
 ├── UserSession (userId, expiresAt, revokedAt?)
 ├── UserSecurityLog (userId, action, status)
 └── UserActionToken (userId, type, tokenHash unique, expiresAt, consumedAt?)
```

---

## 2. Database Enums (`26`)

| Enum                  | Values                                                                                                                                                                                                  |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Role`                | `ADMIN`, `RECRUITER`, `HIRING_MANAGER`, `INTERVIEWER`, `MEMBER`                                                                                                                                         |
| `JobType`             | `FULL_TIME`, `PART_TIME`, `CONTRACT`, `TEMPORARY`, `SEASONAL`, `FREELANCE`, `INTERNSHIP`, `APPRENTICESHIP`, `PER_DIEM`, `VOLUNTEER`                                                                     |
| `JobStatus`           | `DRAFT`, `PUBLISHED`, `CLOSED`, `ARCHIVED`                                                                                                                                                              |
| `ApplicationStage`    | `APPLIED`, `SCREENING`, `INTERVIEW`, `OFFER`, `HIRED`, `REJECTED`                                                                                                                                       |
| `InterviewType`       | `HR_SCREENING`, `TECHNICAL`, `CULTURE_FIT`, `FINAL_ROUND`, `ASSESSMENT`                                                                                                                                 |
| `InterviewFormat`     | `MEET`, `ZOOM`, `TEAMS`, `OFFICE`                                                                                                                                                                       |
| `WorkplaceType`       | `ON_SITE`, `HYBRID`, `REMOTE`, `FIELD`                                                                                                                                                                  |
| `ExperienceLevel`     | `INTERN`, `ENTRY_LEVEL`, `JUNIOR`, `MID_LEVEL`, `SENIOR_LEVEL`, `LEAD`, `MANAGER`, `DIRECTOR`, `EXECUTIVE`                                                                                              |
| `SalaryPeriod`        | `YEAR`, `MONTH`, `HOUR`                                                                                                                                                                                 |
| `Gender`              | `MALE`, `FEMALE`, `OTHER`                                                                                                                                                                               |
| `InviteStatus`        | `ACTIVE`, `EXPIRED`, `REVOKED`                                                                                                                                                                          |
| `EmailTemplateType`   | `APPLICATION_CONFIRMATION`, `INTERVIEW_INVITATION`, `REJECTION`, `OFFER`, `CUSTOM`                                                                                                                      |
| `EmailFlowKey`        | `APPLICATION_RECEIVED`, `INTERVIEW_SCHEDULED`, `APPLICATION_REJECTED`, `APPLICATION_OFFER`                                                                                                              |
| `EmailDeliveryStatus` | `SENT`, `SIMULATED`, `FAILED`                                                                                                                                                                           |
| `EmailScope`          | `SYSTEM`, `ORGANIZATION`                                                                                                                                                                                |
| `SourcingChannel`     | `LINKEDIN`, `INDEED`, `GOOGLE_JOBS`, `CAREER_SITE`, `REFERRAL`, `DIRECT`, `HANDSHAKE`, `EMAIL`, `WE_WORK_REMOTELY`, `STACK_OVERFLOW`, `TWITTER_X`, `REDDIT`, `GLASSDOOR`, `AGENCY`, `FACEBOOK`, `OTHER` |
| `ActivityType`        | `APPLIED`, `STAGE_CHANGED`, `EMAIL_SENT`, `INTERVIEW_SCHEDULED`, `INTERVIEW_UPDATED`, `SCORECARD_SUBMITTED`, `NOTE_ADDED`                                                                               |
| `WebhookEventType`    | `DLQ_ALERT`, `ORPHAN_SPIKE`, `JOB_POSTED`                                                                                                                                                               |
| `WebhookProviderType` | `TELEGRAM`, `DISCORD`, `GENERIC`                                                                                                                                                                        |
| `AiProvider`          | `OPENAI`, `ANTHROPIC`, `GEMINI`, `OPENROUTER`, `OPENAI_COMPATIBLE`                                                                                                                                      |
| `AiScoreStatus`       | `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`                                                                                                                                                          |
| `AiFeatureKey`        | `APPLICATION_SCORING`, `SCREENING_QUESTIONS`, `SCORING_CRITERIA`                                                                                                                                        |
| `AiProxyMode`         | `SINGLE`, `FAILOVER`, `LOAD_BALANCE`                                                                                                                                                                    |
| `AiFeatureRouteMode`  | `INHERIT_DEFAULT`, `SINGLE`, `FAILOVER`, `LOAD_BALANCE`                                                                                                                                                 |
| `AiConnectionStatus`  | `UNTESTED`, `HEALTHY`, `ERROR`                                                                                                                                                                          |
| `UserActionTokenType` | `EMAIL_VERIFY`, `PASSWORD_RESET`                                                                                                                                                                        |

---

## 3. Prisma Models Inventory (`35`)

|  #  | Model                        | Table (`@@map`)                 | Tenant Isolation Column / Rule                                                                                                                                |           Soft Delete            |
| :-: | :--------------------------- | :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------: |
|  1  | `Organization`               | `organization`                  | Root entity (`id`, partial unique `[slug] WHERE "deletedAt" IS NULL`, `ownerId` `Restrict`, optional `logoObjectKey` / `logoMimeType` / `logoUpdatedAt`)      | Yes (`deletedAt`, `deletedById`) |
|  2  | `User`                       | `user`                          | Global identity (`email` unique, `emailVerifiedAt?`, `tokenVersion`, `avatarSource`, `OrganizationMember` join)                                               |                No                |
|  3  | `OrganizationMember`         | `organization_member`           | `organizationId` (Cascade), unique `[organizationId, userId]`, indexed `[userId, lastAccessedAt]`                                                             |                No                |
|  4  | `OrganizationRolePermission` | `organization_role_permission`  | `organizationId` (Cascade), unique `[organizationId, role, permission]`                                                                                       |                No                |
|  5  | `InviteLink`                 | `invite_link`                   | `organizationId` (Cascade), `token` unique, optional `invitedEmail`                                                                                           |                No                |
|  6  | `Job`                        | `job`                           | `organizationId` (Cascade), indexed `[organizationId, deletedAt, status, createdAt]`, structured salary fields (`Min`/`Max`/`Currency`/`Period`/`Negotiable`) | Yes (`deletedAt`, `deletedById`) |
|  7  | `Candidate`                  | `candidate`                     | `organizationId` (Cascade), partial unique `[organizationId, email] WHERE "deletedAt" IS NULL`                                                                | Yes (`deletedAt`, `deletedById`) |
|  8  | `Application`                | `application`                   | Direct `organizationId` (Cascade) + `stageId` (`SetNull` -> `PipelineStage`); partial unique `[candidateId, jobId] WHERE "deletedAt" IS NULL`                 | Yes (`deletedAt`, `deletedById`) |
|  9  | `Interview`                  | `interview`                     | Direct `organizationId` (Cascade) + `interviewerId` (`SetNull` -> `User`), indexed `[organizationId, deletedAt]`                                              | Yes (`deletedAt`, `deletedById`) |
| 10  | `EmailTemplate`              | `email_template`                | `organizationId` (Cascade)                                                                                                                                    |                No                |
| 11  | `EmailFlowConfig`            | `email_flow_config`             | `organizationId` (Cascade), unique `[organizationId, flowKey]`                                                                                                |                No                |
| 12  | `EmailSetting`               | `email_setting`                 | `organizationId` unique (Cascade); holds AES-256 encrypted secrets                                                                                            |                No                |
| 13  | `EmailLog`                   | `email_log`                     | `scope` (`SYSTEM` \| `ORGANIZATION`), optional `organizationId` (Cascade), `applicationId` (`SetNull`)                                                        |                No                |
| 14  | `ActivityLog`                | `activity_log`                  | `organizationId` (Cascade), `candidateId` (Cascade), `applicationId` (`SetNull`)                                                                              |                No                |
| 15  | `CandidateDocument`          | `candidate_document`            | `organizationId` (Cascade), `candidateId` (Cascade), optional `storedFileId` (`SetNull`)                                                                      |                No                |
| 16  | `TrackingLink`               | `tracking_link`                 | `organizationId` (Cascade), partial unique `[token] WHERE "deletedAt" IS NULL`                                                                                | Yes (`deletedAt`, `deletedById`) |
| 17  | `TrackingClick`              | `tracking_click`                | Direct `organizationId` (Cascade), indexed `[organizationId, createdAt]` & `[trackingLinkId, createdAt]`                                                      |                No                |
| 18  | `OrganizationWebhookSetting` | `organization_webhook_setting`  | `organizationId` (Cascade), unique `[organizationId, eventType, provider]`                                                                                    |                No                |
| 19  | `OrganizationAuditLog`       | `organization_audit_log`        | `organizationId` (`Restrict`), `actorId` (`SetNull`)                                                                                                          |                No                |
| 20  | `PlatformAuditLog`           | `platform_audit_log`            | Platform-wide security/admin event table (`organizationId`, `actorId`, `action`, `resource`)                                                                  |                No                |
| 21  | `ApplicationNote`            | `application_note`              | `organizationId` (Cascade), `applicationId` (Cascade)                                                                                                         |                No                |
| 22  | `CandidateNote`              | `candidate_note`                | `organizationId` (Cascade), `candidateId` (Cascade)                                                                                                           |                No                |
| 23  | `PipelineStage`              | `pipeline_stage`                | `organizationId` (Cascade), optional `jobId` (Cascade), ordered `[organizationId, jobId, orderIndex]`                                                         |                No                |
| 24  | `StoredFile`                 | `stored_file`                   | `organizationId` (Cascade), `objectKey` unique (`haihire-resumes` bucket metadata)                                                                            |                No                |
| 25  | `OutboxEvent`                | `outbox_event`                  | `organizationId` (Cascade), transactional outbox (`status`, `nextAttemptAt`)                                                                                  |                No                |
| 26  | `NotificationPreference`     | `notification_preference`       | Workspace and user form a composite primary key.                                                                                                              |                No                |
| 27  | `Notification`               | `notification`                  | Workspace and recipient scope the inbox.                                                                                                                      |                No                |
| 28  | `InviteLinkUsage`            | `invite_link_usage`             | `organizationId` (Cascade), `inviteLinkId` (Cascade), `userId` (`SetNull`), `userEmailSnapshot`, `usedAt`                                                     |                No                |
| 29  | `UserSession`                | `user_session`                  | User-scoped (`userId` Cascade), indexed `[userId, revokedAt, expiresAt]`                                                                                      |                No                |
| 30  | `UserSecurityLog`            | `user_security_log`             | User-scoped (`userId` Cascade), indexed `[userId, createdAt]` & `[userId, action]`                                                                            |                No                |
| 31  | `OrganizationAiSetting`      | `organization_ai_setting`       | `organizationId` unique (Cascade), workspace AI toggle, auto-score flag & default proxy route                                                                 |                No                |
| 32  | `OrganizationAiConnection`   | `organization_ai_connection`    | `organizationId` (Cascade), AES-256 encrypted API key, health status, indexed `[organizationId, isEnabled]`                                                   |                No                |
| 33  | `OrganizationAiFeatureRoute` | `organization_ai_feature_route` | `organizationId` (Cascade), unique `[organizationId, feature]`, per-feature proxy routing                                                                     |                No                |
| 34  | `ApplicationAiEvaluation`    | `application_ai_evaluation`     | `organizationId` (Cascade), `applicationId` unique (Cascade), AI score breakdown & status, indexed `[organizationId, status]`                                 |                No                |
| 35  | `UserActionToken`            | `user_action_token`             | User-scoped (`userId` Cascade), `tokenHash` unique, indexed `[userId, type, consumedAt, expiresAt]` & `[expiresAt]`                                           |                No                |

---

## 4. Schema Evolution & Critical Query Invariants

- **PostgreSQL Datasource Configuration:** Since Prisma `7`, `datasource db` in `schema.prisma` omits inline `url`; database connections resolve from `apps/api/prisma.config.ts` (`env("DATABASE_URL")`) and `PrismaPg` at runtime.
- **Schema Synchronization:** Versioned SQL migrations (`30` migration directories in `apps/api/src/prisma/migrations/`, including Wave 2 partial unique indexes and default pipeline stage columns in `20261129000000_wave2_unique_indexes_and_default_stages` through `20261223000000_rejected_application_retention_days`) apply via `pnpm db:migrate` (`prisma migrate deploy`) + `pnpm db:generate`.
- **Partial Unique Indexes & 30-Day Soft Delete Recovery:** All `6` core entities (`Organization`, `Job`, `Candidate`, `Application`, `TrackingLink`, `Interview`) support soft delete with `deletedAt` + `deletedById` and a 30-day self-service recovery window (`SOFT_DELETE_RECOVERY_DAYS = 30`). `Organization` (`uq_organization_slug_active` on `[slug]`), `Candidate` (`[organizationId, email]`), `Application` (`uq_application_candidate_job_active` on `[candidateId, jobId]`), `TrackingLink` (`[token]`), `EmailTemplate` (`uq_email_template_org_type_system` on `[organizationId, type]` where `"isSystem" = true`), and `PipelineStage` (`uq_pipeline_stage_default_job_category` on `[organizationId, jobId, category]` where `"isDefault" = true`) use PostgreSQL partial unique indexes (`WHERE "deletedAt" IS NULL` or partial predicate); `Organization` additionally enforces a 30-day slug reservation window in `OrganizationsCoreService`. Deleting a parent (`Organization`, `Job`, `Candidate`, `Application`) preserves child `deletedAt` timestamps so restoring a parent brings back previously active children without touching previously deleted children.
- **Strict Tenant Column Isolation & RLS:** `30` of `35` models carry `organizationId` (only `Organization`, `User`, `UserSession`, `UserSecurityLog`, and `UserActionToken` omit it), and all `30` tenant-scoped tables enforce PostgreSQL `FORCE ROW LEVEL SECURITY` via `haihire_rls_user` (`SET LOCAL ROLE haihire_rls_user` inside `PrismaService.transaction()`).
- **Operational Data Retention, Permanent Purge & Outbox Relay:** Daily BullMQ retention job (`audit-log-retention-queue` / `audit-log-retention-dlq`, `03:00`) purges expired org audit logs (under per-org `auditLogRetentionDays`) and cleans expired/revoked `UserSession`, old `UserSecurityLog`, expired/consumed `UserActionToken`, aged `Notification`, and processed `OutboxEvent` rows inside `withSystemRlsBypass`. A dedicated daily BullMQ permanent purge worker (`permanent-purge-queue` / `permanent-purge-dlq`, `30 3 * * *`) enforces Vietnam Law `91/2025/QH15` Art. 25(1) using `Organization.rejectedApplicationRetentionDays` (`7..365`, default `30`) and the composite `Application` index `[organizationId, stage, talentPoolConsent, deletedAt]`: Scope A locks and rechecks rejected non-consenting applications (`COALESCE(rejectedAt, updatedAt) < cutoff`), redacts `EmailLog` PII (`recipientEmail`, `recipientName`, `subject`, `body`) to `"[REDACTED]"`, deletes linked `ActivityLog` rows, locks the parent `Candidate` `FOR UPDATE` and prunes it only when zero applications remain, and safely dereferences unshared S3 objects (including recoverable trashed `Candidate` references) via `ORPHAN_CLEANUP_QUEUE`; Scope B drains and permanently deletes expired 30-day soft-deleted records in safe child-to-parent order (`interview` -> `application` -> `tracking_link` -> `candidate` -> `job` -> `organization`), clearing `onDelete: Restrict` tables (`EmailLog`, `ActivityLog`, `OrganizationAuditLog`), writing a zero-PII `PlatformAuditLog` (`ORG_PERMANENTLY_DELETED`), and deleting tenant S3 prefixes. Account erasure (`DELETE /auth/me`) similarly redacts `InviteLinkUsage.userEmailSnapshot` to `"[deleted-user]"`, preserves `OrganizationAuditLog` rows with `actorId` set to `NULL` via `SetNull` while clearing `actorNameSnapshot`/`actorEmailSnapshot`, and preserves `ActivityLog` rows (no `User` FK). Failed/retried transactional outbox relays execute via `outbox-relay-queue` / `outbox-relay-dlq`.
