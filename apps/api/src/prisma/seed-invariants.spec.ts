import { describe, expect, it } from "vitest";
import { AUDIT_RESOURCES } from "@haihire/shared";
import { EncryptionService } from "../common/encryption.service";
import { computeScoringInputHash } from "../ai/ai-scoring-hash.util";
import { buildJobBlueprintTemplates } from "./seed-ai-profiles.util";
import { createSeedClock } from "./seed/seed-time.util";
import { buildSeedJobSpecs, resolveJobDates } from "./seed/seed-jobs.util";
import {
  buildApplicationAiEvaluation,
  buildDemo1DisabledSampleAiConfig,
} from "./seed/seed-ai-evaluations.util";
import {
  buildEmailFlowConfigsSeed,
  buildEmailLogsSeed,
  buildLocalizedEmailTemplates,
} from "./seed/seed-engagement.util";
import {
  buildDeletedOrganizationsSeed,
  buildInviteLinksSeed,
  buildOrgAuditLogsSeed,
  buildRolePermissionOverridesSeed,
  buildUserSessionsAndLogsSeed,
  buildWebhookSettingsSeed,
} from "./seed/seed-governance.util";

const detUuid = (ns: string, orgIdx: number, itemIdx: number) =>
  `00000000-${ns}-4${orgIdx.toString(16).padStart(3, "0")}-8000-${itemIdx.toString(16).padStart(12, "0")}`;

describe("seed overhaul invariants", () => {
  const clock = createSeedClock("2026-12-20T12:00:00.000Z");

  it("covers all 10 JobTypes, 4 Workplaces, 9 ExperienceLevels, 4 JobStatuses with valid causal dates", () => {
    const specs = buildSeedJobSpecs(1, "vi", 20);
    expect(new Set(specs.map((s) => s.status))).toEqual(
      new Set(["PUBLISHED", "DRAFT", "CLOSED", "ARCHIVED"]),
    );
    expect(new Set(specs.map((s) => s.type))).toEqual(
      new Set([
        "FULL_TIME",
        "PART_TIME",
        "CONTRACT",
        "TEMPORARY",
        "SEASONAL",
        "FREELANCE",
        "INTERNSHIP",
        "APPRENTICESHIP",
        "PER_DIEM",
        "VOLUNTEER",
      ]),
    );
    expect(new Set(specs.map((s) => s.workplace))).toEqual(
      new Set(["ON_SITE", "HYBRID", "REMOTE", "FIELD"]),
    );
    expect(new Set(specs.map((s) => s.experienceLevel))).toEqual(
      new Set([
        "INTERN",
        "ENTRY_LEVEL",
        "JUNIOR",
        "MID_LEVEL",
        "SENIOR_LEVEL",
        "LEAD",
        "MANAGER",
        "DIRECTOR",
        "EXECUTIVE",
      ]),
    );

    for (const spec of specs) {
      const dates = resolveJobDates(spec, clock);
      if (dates.applicationDeadline && dates.startDate) {
        expect(dates.startDate.getTime()).toBeGreaterThanOrEqual(
          dates.applicationDeadline.getTime(),
        );
      }
      if (spec.status === "CLOSED" || spec.status === "ARCHIVED") {
        expect(dates.applicationDeadline).not.toBeNull();
        expect(dates.applicationDeadline!.getTime()).toBeLessThan(
          clock.anchorMs,
        );
      }
    }
    // Pinned Demo 1 statuses
    expect(specs[1].status).toBe("PUBLISHED");
    expect(specs[8].status).toBe("PUBLISHED");
    expect(specs[13].status).toBe("CLOSED");
    expect(specs[14].status).toBe("DRAFT");
  });

  it("covers all 9 screening question types, autoScore=true, and Custom scoring category", () => {
    const questionTypes = new Set<string>();
    const categories = new Set<string>();
    let hasAutoScoreTrue = false;

    for (let i = 0; i < 20; i++) {
      const tpl = buildJobBlueprintTemplates(
        i,
        `Role ${i}`,
        "Engineering",
        "vi",
      );
      for (const q of tpl.applicationFormConfig.screeningQuestions) {
        questionTypes.add(q.type);
      }
      if (tpl.scoringConfig.autoScore) hasAutoScoreTrue = true;
      for (const c of tpl.scoringConfig.criteria) {
        categories.add(c.category);
      }
    }

    expect(questionTypes).toEqual(
      new Set([
        "short_text",
        "long_text",
        "number",
        "yes_no",
        "single_choice",
        "multiple_choice",
        "url",
        "date",
        "file_upload",
      ]),
    );
    expect(hasAutoScoreTrue).toBe(true);
    expect(categories.has("Custom")).toBe(true);
  });

  it("produces accurate stale vs fresh AI inputHash and decryptable disabled sample AI connections", () => {
    const tpl = buildJobBlueprintTemplates(
      0,
      "Full-Stack",
      "Engineering",
      "vi",
    );
    const baseInput = {
      id: "00000000-5003-4001-8000-000000000001",
      organizationId: "00000000-0000-4000-8000-000000000010",
      applicationId: "00000000-0000-4000-8000-000000000302",
      jobTitle: "Full-Stack",
      jobDescription: "<p>React & NestJS</p>",
      experienceLevel: "SENIOR_LEVEL",
      workplace: "HYBRID",
      scoringConfig: tpl.scoringConfig,
      resumeUrl: "/haihire-resumes/test.pdf",
      resumeFileName: "test.pdf",
      coverLetter: "Hello",
      screeningAnswers: [],
      locale: "vi" as const,
      scoredAt: clock.hoursAgo(2),
      seedIndex: 1,
    };

    const realHash = computeScoringInputHash({
      jobTitle: baseInput.jobTitle,
      jobDescription: baseInput.jobDescription,
      experienceLevel: baseInput.experienceLevel,
      workplace: baseInput.workplace,
      scoringConfig: baseInput.scoringConfig,
      resumeUrl: baseInput.resumeUrl,
      resumeFileName: baseInput.resumeFileName,
      coverLetter: baseInput.coverLetter,
      screeningAnswers: baseInput.screeningAnswers,
    });

    const fresh = buildApplicationAiEvaluation({
      ...baseInput,
      disposition: "STRONG",
    });
    const stale = buildApplicationAiEvaluation({
      ...baseInput,
      disposition: "STALE",
    });
    expect(fresh?.evaluationRow.inputHash).toBe(realHash);
    expect(stale?.evaluationRow.inputHash).not.toBe(realHash);

    const sampleAi = buildDemo1DisabledSampleAiConfig(
      baseInput.organizationId,
      clock,
    );
    expect(sampleAi.setting.isEnabled).toBe(false);
    expect(sampleAi.connections).toHaveLength(2);
    const enc = new EncryptionService();
    for (const c of sampleAi.connections) {
      expect(c.isEnabled).toBe(false);
      expect(enc.decrypt(c.encryptedApiKey)).toBeTruthy();
    }
  });

  it("covers all email statuses, invite states, webhooks, 13 audit resources, sessions, and deleted orgs", () => {
    const orgId = "00000000-0000-4000-8000-000000000010";
    const tpls = buildLocalizedEmailTemplates(
      1,
      orgId,
      "vi",
      clock,
      detUuid,
      "1004",
    );
    const flows = buildEmailFlowConfigsSeed(
      1,
      orgId,
      tpls,
      clock,
      detUuid,
      "1005",
    );
    expect(flows.some((f) => f.enabled)).toBe(true);

    const logs = buildEmailLogsSeed(
      1,
      orgId,
      "Demo 1",
      "careers@tun.io.vn",
      "vi",
      tpls,
      Array.from({ length: 8 }, (_, idx) => ({
        applicationId: detUuid("5001", 1, idx + 1),
        candidateId: detUuid("4001", 1, idx + 1),
        candidateName: `Cand ${idx}`,
        candidateEmail: `cand${idx}@tun.io.vn`,
        jobTitle: "Role",
        createdAt: clock.daysAgo(10),
      })),
      clock,
      detUuid,
    );
    expect(new Set(logs.map((l) => l.status))).toEqual(
      new Set(["SENT", "SIMULATED", "FAILED"]),
    );
    expect(logs.some((l) => l.scope === "SYSTEM")).toBe(true);

    const invites = buildInviteLinksSeed(1, orgId, "u-1", [], clock, detUuid);
    expect(new Set(invites.links.map((l) => l.status))).toEqual(
      new Set(["ACTIVE", "EXPIRED", "REVOKED"]),
    );
    const openLinks = invites.links.filter((l) => l.invitedEmail === null);
    expect(new Set(openLinks.map((l) => l.status))).toEqual(
      new Set(["ACTIVE", "EXPIRED", "REVOKED"]),
    );
    expect(
      openLinks.some((l) => l.maxUses !== null && l.usesCount === l.maxUses),
    ).toBe(true);

    const overrides = buildRolePermissionOverridesSeed(
      1,
      orgId,
      clock,
      detUuid,
    );
    expect(
      overrides.some((o) => o.role === "MEMBER" || o.role === "ADMIN"),
    ).toBe(false);

    const webhooks = buildWebhookSettingsSeed(1, orgId, "u-1", clock, detUuid);
    expect(new Set(webhooks.map((w) => w.provider))).toEqual(
      new Set(["TELEGRAM", "DISCORD", "GENERIC"]),
    );
    expect(new Set(webhooks.map((w) => w.eventType))).toEqual(
      new Set(["DLQ_ALERT", "JOB_POSTED", "ORPHAN_SPIKE"]),
    );

    const audit = buildOrgAuditLogsSeed(
      1,
      orgId,
      "vi",
      { id: "u-1", name: "Admin", email: "a@tun.io.vn" },
      { id: "u-2", name: "Sec", email: "b@tun.io.vn" },
      {
        jobId: "j-1",
        jobTitle: "Job",
        candidateId: "c-1",
        candidateName: "Cand",
        appId: "a-1",
        interviewId: "i-1",
        linkId: "l-1",
      },
      clock,
      detUuid,
    );
    expect(new Set(audit.map((a) => a.resource))).toEqual(
      new Set(Object.values(AUDIT_RESOURCES)),
    );

    const sec = buildUserSessionsAndLogsSeed(["u-1"], clock);
    expect(sec.sessions.some((s) => s.revokedAt !== null)).toBe(true);
    expect(sec.sessions.some((s) => s.revokedAt === null)).toBe(true);

    const deletedOrgs = buildDeletedOrganizationsSeed(
      "00000000-0000-4000-8000-000000000001",
      clock,
    );
    expect(deletedOrgs).toHaveLength(2);
    expect(deletedOrgs.some((o) => o.slug === "demo-1")).toBe(true);
  });
});
