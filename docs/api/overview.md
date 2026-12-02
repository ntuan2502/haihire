# REST & SSE API Overview (`15` Controllers / `152` Endpoints)

HaiHire exposes a REST API plus one Server-Sent Events (SSE) stream from `apps/api` (`PORT=3001` default, routed by Caddy App Gateway in [deploy/caddy/Caddyfile](../../deploy/caddy/Caddyfile)).

---

## 1. Common Request & Error Contract

- **Authentication:** `JwtAuthGuard` accepts `haihire_token` HttpOnly cookie or `Authorization: Bearer <token>` header; `TenantGuard` enforces `organizationId` access on scoped queries/bodies/params.
- **Validation:** Controllers validate inputs via `@Body(DtoPipe(...))` and `@Query(DtoPipe(...))`.
- **Standard Error Envelope (`GlobalExceptionFilter`):**

```json
{
  "statusCode": 400,
  "code": "VALIDATION_ERROR",
  "message": ["email must be an email"],
  "params": {}
}
```

Every `APP_ERROR_CODES` key (`78` codes in [packages/shared/src/errors.ts](../../packages/shared/src/errors.ts)) maps to localized English and Vietnamese messages via `getApiErrorMessage()` on the frontend.

---

## 2. Endpoint Surface Summary (`152` Total)

| Controller                  | Prefix              | Endpoints | Highlights & Primary Auth                                                                                                                                                                                                                                                                                                                                                                                                                     |
| :-------------------------- | :------------------ | :-------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppController`             | `/`                 |    `3`    | `GET /`, `GET /health` (Postgres/Redis/MinIO probes), `GET /metrics` (`METRICS_TOKEN` Bearer)                                                                                                                                                                                                                                                                                                                                                 |
| `AuthController`            | `/auth`             |   `16`    | `POST login/register/refresh/logout/change-password`, `GET me`, `PATCH me/profile`, `PATCH me/preferences`, `POST/PATCH me/avatar`, `GET avatars/:userId`, `GET me/permissions`, `GET sessions`, `DELETE sessions/:sessionId`, `POST sessions/revoke-others`, `GET security-logs`                                                                                                                                                             |
| `OrganizationsController`   | `/organizations`    |   `34`    | `POST /`, `POST /join`, `GET my`, `GET my/all`, `GET my/deleted`, `POST :id/restore`, `POST switch`, `POST my/leave`, members CRUD, role permission overrides/resets, `GET my/audit-log`, `GET my/audit-log/export`, `GET my/audit-log/stats`, `PATCH my/audit-log/retention`, `PATCH/DELETE my`, `POST/DELETE my/logo`, `POST my/transfer-ownership`, invite links CRUD/resend/usages/public/join, `GET public/:slug`, `GET public/:id/logo` |
| `TrashController`           | `/trash`            |    `2`    | `GET /` (list recoverable soft-deleted items within 30 days), `POST :entityType/:id/restore` (`JwtAuthGuard` + `ActiveTenantGuard`, role/delete-permission scoped)                                                                                                                                                                                                                                                                            |
| `JobsController`            | `/jobs`             |   `11`    | `GET /`, `GET public`, `GET careers/:orgSlug/:jobSlug`, `GET :id`, `POST screening-questions/generate`, `POST generate-scoring-criteria`, `POST /`, `PATCH :id`, `DELETE :id`, `GET :id/stages`, `PATCH :id/stages`                                                                                                                                                                                                                           |
| `CandidatesController`      | `/candidates`       |   `16`    | `GET /`, `GET check-duplicate`, `POST parse-cv`, `POST import/preview`, `POST import/commit`, `GET :id`, `POST /`, `PATCH :id`, `DELETE :id`, documents upload/download/delete (`3`), notes CRUD (`4`)                                                                                                                                                                                                                                        |
| `ApplicationsController`    | `/applications`     |   `17`    | `GET /`, `GET stats`, `GET job/:jobId`, `POST job/:jobId/ai-score-batch`, `POST :id/ai-score`, `GET :id`, `POST apply`, `PATCH :id/stage`, `PATCH :id`, `DELETE :id`, documents upload/download/delete (`3`), notes CRUD (`4`)                                                                                                                                                                                                                |
| `InterviewsController`      | `/interviews`       |    `6`    | `GET /`, `GET :id`, `POST /`, `PATCH :id/scorecard`, `PATCH :id`, `DELETE :id`                                                                                                                                                                                                                                                                                                                                                                |
| `ActivitiesController`      | `/activities`       |    `3`    | `GET candidate/:candidateId`, `GET application/:applicationId`, `POST /`                                                                                                                                                                                                                                                                                                                                                                      |
| `EmailController`           | `/email`            |   `14`    | `GET variables`, templates CRUD + duplicate + `by-type/:type` (`6`), `GET flows`, `PUT flows/:flowKey`, `GET/PUT settings`, `POST send`, `POST test`, `GET logs`                                                                                                                                                                                                                                                                              |
| `SourcingController`        | `/sourcing`         |    `8`    | `GET stats`, `GET links`, `GET links/:id`, `POST links`, `PATCH links/:id`, `DELETE links/:id`, `GET attribution-log`, `POST public/click`                                                                                                                                                                                                                                                                                                    |
| `WebhookSettingsController` | `/webhook-settings` |    `6`    | `GET /`, `GET :id`, `POST /`, `PATCH :id`, `DELETE :id`, `POST test`                                                                                                                                                                                                                                                                                                                                                                          |
| `NotificationsController`   | `/notifications`    |    `6`    | `GET /`, `GET/PUT preferences`, `PATCH read`, `PATCH :id/read`, `PATCH :id/unread`. Requires an active workspace and scopes records to the signed-in user.                                                                                                                                                                                                                                                                                    |
| `AiSettingsController`      | `/ai-settings`      |    `9`    | `GET status`, `GET /`, `PUT policy`, `POST connections`, `PATCH connections/:id`, `DELETE connections/:id`, `POST connections/test`, `PUT routes`, `POST routes/:feature/test`                                                                                                                                                                                                                                                                |
| `EventsController`          | `/events`           |    `1`    | `@Sse("sse")` (`GET /events/sse`) real-time workspace event stream                                                                                                                                                                                                                                                                                                                                                                            |

---

## 3. Domain Error Codes Catalog (`78` `APP_ERROR_CODES`)

- **Organizations (`23`):** `ORG_SLUG_ALREADY_EXISTS`, `ORG_NOT_FOUND`, `ORG_NAME_REQUIRED`, `ORG_SLUG_REQUIRED`, `ORG_MEMBER_ALREADY_EXISTS`, `ORG_INVITE_INVALID`, `ORG_INVITE_EXPIRED`, `ORG_INVITE_REVOKED`, `ORG_INVITE_MAX_USES_REACHED`, `ORG_INVITE_EMAIL_MISMATCH`, `ORG_USER_NO_ORG`, `ORG_CANNOT_CHANGE_OWNER_ROLE`, `ORG_CANNOT_CHANGE_SELF_ROLE`, `ORG_CANNOT_REMOVE_SELF`, `ORG_CANNOT_REMOVE_OWNER`, `ORG_OWNER_CANNOT_LEAVE`, `ORG_CANNOT_TRANSFER_TO_SELF`, `ORG_TRANSFER_TARGET_NOT_MEMBER`, `ORG_NOT_OWNER`, `ORG_MEMBER_NOT_FOUND`, `ORG_FORBIDDEN_ACTION`, `ORG_ADMIN_PERMISSIONS_IMMUTABLE`, `ORG_DELETED`
- **Trash & Soft-Delete Recovery (`5`):** `RECOVERY_WINDOW_EXPIRED`, `RESTORE_PARENT_DELETED`, `RESTORE_CONFLICT_EMAIL`, `RESTORE_CONFLICT_APPLICATION`, `RESTORE_CONFLICT_SLUG`
- **Jobs (`4`):** `JOB_NOT_FOUND`, `JOB_ID_REQUIRED`, `JOB_NOT_ACCEPTING_APPLICATIONS`, `JOB_INVALID_ORGANIZATION`
- **Applications & Uploads (`13`):** `APPLICATION_NOT_FOUND`, `APPLICATION_INVALID_ORGANIZATION`, `APPLICATION_INVALID_STAGE_TRANSITION`, `APPLICATION_STAGE_CONFLICT`, `CANDIDATE_INFO_REQUIRED`, `CANDIDATE_ORG_MISMATCH`, `CANDIDATE_ALREADY_APPLIED`, `DOCUMENT_FILE_REQUIRED`, `DOCUMENT_UPLOAD_FAILED`, `DOCUMENT_NOT_FOUND`, `DOCUMENT_RETRIEVE_FAILED`, `UPLOAD_TRUNCATED_FILE`, `TENANT_ID_REQUIRED_FOR_UPLOAD`
- **Candidates (`3`):** `CANDIDATE_NOT_FOUND`, `CANDIDATE_EMAIL_EXISTS`, `CANDIDATE_ORG_REQUIRED`
- **Interviews (`3`):** `INTERVIEW_NOT_FOUND`, `INTERVIEW_APP_NOT_FOUND`, `INTERVIEW_INVALID_ORGANIZATION`
- **Email Settings & Templates (`6`):** `EMAIL_TEMPLATE_NOT_FOUND`, `EMAIL_TEMPLATE_SYSTEM_PROTECTED`, `EMAIL_FLOW_NOT_FOUND`, `EMAIL_SETTINGS_NOT_FOUND`, `EMAIL_SETTINGS_INVALID`, `EMAIL_ORG_REQUIRED`
- **Auth & Permissions (`8`):** `INVALID_CREDENTIALS`, `INVALID_CURRENT_PASSWORD`, `USER_EMAIL_EXISTS`, `USER_SESSION_EXPIRED`, `UNAUTHORIZED`, `FORBIDDEN`, `FORBIDDEN_READ_ONLY`, `SSE_UNAUTHORIZED`
- **Sourcing (`1`):** `TRACKING_LINK_NOT_FOUND`
- **Webhook Settings (`3`):** `WEBHOOK_SETTING_NOT_FOUND`, `WEBHOOK_TEST_FAILED`, `WEBHOOK_PROVIDER_MISMATCH`
- **AI Settings & Generation (`5`):** `AI_NOT_CONFIGURED`, `AI_CONNECTION_NOT_FOUND`, `AI_CONNECTION_FAILED`, `AI_ALL_PROVIDERS_FAILED`, `AI_GENERATION_FAILED`
- **Common & Resources (`4`):** `GENERIC_ERROR`, `VALIDATION_ERROR`, `RESOURCE_NOT_FOUND`, `NETWORK_ERROR`
