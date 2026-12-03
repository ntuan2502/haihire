# HaiHire Shared Package (`@haihire/shared`)

Zero-duplication TypeScript domain contracts consumed directly by both `apps/api` and `apps/web`.

---

## Contents (`src/`)

- **Error Codes & Payloads (`src/errors.ts`):** Strongly-typed `APP_ERROR_CODES` (`AppErrorCode`, `ApiErrorPayload`, `ErrorLocaleDictionary`) shared by backend `AppException`s and frontend `getApiErrorMessage` (see [Project Metrics](../../docs/PROJECT_METRICS.md) for live count).
- **RBAC Matrix (`src/permissions.ts`):** `5` roles (`ADMIN`, `RECRUITER`, `HIRING_MANAGER`, `INTERVIEWER`, `MEMBER`), granular `Permission` keys, default `PERMISSIONS` mapping, and `hasPermission(role, permission, isOwner)`.
- **Real-Time Events (`src/events.ts`):** Typed `APP_EVENT_TYPES` (`AppEventType`, `AppEvent`, `isAppEventType`).
- **Validation Schemas (`src/schemas/`):** Pure Zod schemas (`application`, `auth`, `candidate`, `candidate-import`, `interview`, `job`, `note`, `organization`, `sourcing`) usable with backend `DtoPipe(...)` and frontend form validation.
- **Domain Modules:** `ai.ts`, `ai-features.ts`, `ai-providers.ts`, `application-form.ts`, `applications.ts`, `audit-log.ts`, `brand.ts`, `candidates.ts`, `common.ts`, `csv.ts`, `email-templates.ts`, `interviews.ts`, `jobs.ts`, `localization.ts`, `notifications.ts`, `number-format.ts`, `organizations.ts`, `person-name.ts`, `salary.ts`, `slug.ts`, `sourcing.ts`, `timezones.ts`, `trash.ts`, `uploads.ts`, `users.ts`, `webhooks.ts` (including `16` `SourcingChannel` values, stage transition helpers, and localization defaults).

---

## Verification

```bash
pnpm --filter @haihire/shared build
pnpm --filter @haihire/shared typecheck
```
