---
name: haihire-domain-workflows
description: Documents HaiHire core ATS business invariants, stage transitions, optimistic version locking, transactional application creation sagas, interview scheduling and scorecard ownership, 30-day soft-delete parent-child trash recovery, org ownership transfer, and Redis sourcing click locks. Use when editing applications, interviews, trash, organizations, or sourcing modules.
---

# HaiHire Domain Workflows & State Invariants Skill

Authoritative domain rules across `packages/shared/src/applications.ts` and `apps/api/src/` domain sub-services (`applications`, `interviews`, `trash`, `organizations`, `sourcing`).

---

## 1. Application Stage Transitions (`ApplicationsStageService`)

Authoritative transition map: `VALID_APPLICATION_STAGE_TRANSITIONS` (`packages/shared/src/applications.ts`), enforced in `apps/api/src/applications/services/applications-stage.service.ts`.
- **Terminal & Reopen Rules:** `HIRED` is terminal (`VALID_APPLICATION_STAGE_TRANSITIONS.HIRED = []` — cannot transition further). Reopening an application out of `REJECTED` MUST clear `rejectionReason: null` and `rejectedAt: null`.
- **Dual `stage` + `stageId` Sync:** Keep the canonical `ApplicationStage` enum (`stage`) synchronized with custom column `stageId` (`PipelineStage.category`) on every move.
- **Optimistic Concurrency Control:** Stage updates include expected `version` in conditional writes (`version: { increment: 1 }`); version mismatches throw `409` `APP_ERROR_CODES.APPLICATION_STAGE_CONFLICT`.
- **Atomic Outbox & Permission-Gated Mail:** Persist `OutboxEvent` (`"APPLICATION_STAGE_CHANGED"`) inside the same DB transaction as the stage update. Optional flow notification emails check `email:send` permission cleanly and enqueue asynchronously after commit.

---

## 2. Public Application Creation Saga (`ApplicationsSagaService`)

Enforced in `apps/api/src/applications/services/applications-saga.service.ts`:
1. **Pre-Transaction Validation & Upload:** Verify `Job` is `PUBLISHED` (`JOB_NOT_ACCEPTING_APPLICATIONS`), upload resume to private tenant prefix `tenants/<orgId>/...` in Silo/MinIO BEFORE opening any PostgreSQL transaction.
2. **Atomic DB Transaction (`runInTransaction`):** Lock active `job` and `organization` rows (`FOR SHARE`), upsert/restore active `candidate` (with 1-time retry on concurrent email `P2002` race within the same org), create `Application` + `CandidateDocument` (`StoredFile`), and enforce mode-specific sourcing attribution:
   - **Anonymous public apply:** `trackingLink` -> `referrer` -> `DIRECT` (ignores supplied `dto.sourceChannel` when neither tracking link nor referrer is present).
   - **Recruiter mode:** `trackingLink` -> `referrer` -> explicit `sourceChannel` -> `DIRECT`.
3. **Failure Compensation & Minimal Public Response:** If the transaction fails after file upload, attempt immediate MinIO object deletion and fall back to enqueuing `orphan-cleanup-queue`. Public apply endpoints MUST return only `{ id, jobId, stage, createdAt }` with zero PII echo (`CANDIDATE_ALREADY_APPLIED` / existing candidate emails never leak private candidate details publicly).

---

## 3. Interview Scheduling & Scorecards (`InterviewsScheduleService` & `InterviewsScorecardService`)

Enforced in `apps/api/src/interviews/services/`:
- **Parent Preconditions & Row Locks:** Reject scheduling when the application is `REJECTED` or when parent `application`, `candidate`, or `job` is soft-deleted (`deletedAt != null`). Inside `runInTransaction`, acquire `FOR UPDATE` on `application` and `FOR SHARE` on `candidate`, `job`, and `pipeline_stage`.
- **Auto-Advance Invariant:** Scheduling an interview on an application in `APPLIED` or `SCREENING` atomically advances it to `INTERVIEW`, increments `application.version`, syncs `stageId` to the `INTERVIEW` `PipelineStage`, and writes an atomic `OutboxEvent`.
- **Timezone & Scorecard Ownership:** Convert scheduled local dates/times with DST-aware `combineDateTimeInTimezone`. For `INTERVIEWER` actors, scorecard submission (`InterviewsScorecardService`) verifies assignment ownership (`interview.interviewerId === actor.id`) cleanly inside the tenant boundary.

---

## 4. 30-Day Soft-Delete Trash & Parent-Child Recovery (`TrashService`)

Enforced in `apps/api/src/trash/trash.service.ts` (`SOFT_DELETE_RECOVERY_DAYS = 30`):
- **6 Soft-Delete Models:** `Organization`, `Job`, `Candidate`, `Application`, `TrackingLink`, `Interview` (`deletedAt`, `deletedById`). Soft-deleting a parent cascades only to active children using a shared `deletedAt` timestamp so previously trashed children preserve their earlier timestamps.
- **Strict Restore Order & Safety:** Restores follow `job` / `candidate` -> `tracking_link` -> `application` -> `interview`. Inside `runInTransaction`, lock required active parents with `FOR SHARE` (rejecting with `RESTORE_PARENT_DELETED` if any parent remains deleted), reject expired windows with `RECOVERY_WINDOW_EXPIRED`, and restore only child records whose `deletedAt` matches the parent's cascade timestamp (preventing accidental resurrection of independently deleted children).

---

## 5. Organization Ownership, Org Restore & Sourcing Click Locks

- **Ownership Transfer (`apps/api/src/organizations/services/organizations-core.service.ts`):**
  - Block self-transfer (`ORG_CANNOT_TRANSFER_TO_SELF`) and non-member targets (`ORG_TRANSFER_TARGET_NOT_MEMBER`).
  - Execute conditional `update` guarded by `where: { id, ownerId: currentOwnerId }` (`ORG_NOT_OWNER`) and promote the new owner's `OrganizationMember.role` to `ADMIN` atomically inside the same transaction.
- **Organization Slug Reservation on Restore:** `restoreOrg` verifies slug uniqueness not only against active orgs (`deletedAt: null`) but also against other recoverable soft-deleted orgs within the `30`-day window (`RESTORE_CONFLICT_SLUG`).
- **Sourcing Click Locks (`apps/api/src/sourcing/services/sourcing-lock.service.ts`):** Public click tracking acquires a short distributed Redis lock `click:lock:${token}` (`SET ... PX 5000 NX`) with atomic Lua release script, degrading fail-open cleanly if Redis is temporarily unavailable.
