import { describe, it, expect } from "vitest";
import {
  submitScorecardSchema,
  resolveChannelFromDomain,
  SourcingChannel,
  interpolateEmail,
  interpolateEmailSubject,
  hasPermission,
  Role,
  formatPersonDisplayName,
  DEFAULT_JOB_APPLICATION_FORM_CONFIG,
  jobApplicationFormConfigSchema,
  normalizeJobApplicationFormConfig,
  screeningAnswerSubmissionSchema,
  isValidDateOnlyString,
  isValidHttpUrl,
  isScreeningFileAnswer,
  createAiConnectionSchema,
  updateAiPolicySchema,
  updateAiFeatureRoutesSchema,
  testAiConnectionSchema,
  generateScreeningQuestionsSchema,
  AUDIT_ACTIONS,
  AUDIT_ACTION_REGISTRY,
  AUDIT_RESOURCES,
  SENSITIVE_AUDIT_ACTIONS,
  inferAuditVerb,
  filterCandidatePhoneInput,
  parseCandidatePhone,
  canonicalizeCandidatePhone,
  isValidCandidatePhone,
  candidatePhoneSchema,
  createCandidateSchema,
  createApplicationSchema,
  isValidEmail,
  isValidOrganizationSlug,
  slugify,
  buildCareerJobSlug,
  buildCareerJobPath,
  ORG_SLUG_REGEX,
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  publicApplySchema,
  deleteAccountSchema,
  updateOrganizationSchema,
} from "../index";

describe("@haihire/shared Contracts", () => {
  describe("submitScorecardSchema", () => {
    it("accepts a valid structured scorecard object", () => {
      const result = submitScorecardSchema.safeParse({
        scorecard: {
          overallRating: 4,
          recommendation: "YES",
          technicalScore: 5,
          feedback: "Strong system design",
        },
      });
      expect(result.success).toBe(true);
    });

    it("accepts a valid JSON-stringified scorecard", () => {
      const result = submitScorecardSchema.safeParse({
        scorecard: JSON.stringify({
          overallRating: 5,
          recommendation: "STRONG_YES",
          feedback: "Excellent interview",
        }),
      });
      expect(result.success).toBe(true);
    });

    it("rejects arbitrary unvalidated records such as { scorecardData: { overallRating: 999 } }", () => {
      const result = submitScorecardSchema.safeParse({
        scorecard: {
          scorecardData: { overallRating: 999 },
        },
      });
      expect(result.success).toBe(false);
    });

    it("rejects invalid JSON strings and out-of-range JSON stringified scorecards", () => {
      expect(
        submitScorecardSchema.safeParse({ scorecard: "{invalid json" }).success,
      ).toBe(false);
      expect(
        submitScorecardSchema.safeParse({ scorecard: "plain string" }).success,
      ).toBe(false);
      expect(
        submitScorecardSchema.safeParse({
          scorecard: JSON.stringify({
            overallRating: 999,
            recommendation: "YES",
          }),
        }).success,
      ).toBe(false);
    });
  });

  describe("resolveChannelFromDomain", () => {
    it("uses domain boundary matching and avoids false substring hits for x.com", () => {
      expect(resolveChannelFromDomain("https://dropbox.com/file")).not.toBe(
        SourcingChannel.TWITTER_X,
      );
      expect(resolveChannelFromDomain("https://dropbox.com/file")).toBe(
        SourcingChannel.OTHER,
      );
      expect(resolveChannelFromDomain("https://netflix.com")).not.toBe(
        SourcingChannel.TWITTER_X,
      );
      expect(resolveChannelFromDomain("https://netflix.com")).toBe(
        SourcingChannel.OTHER,
      );
      expect(resolveChannelFromDomain("notx.com")).toBe(SourcingChannel.OTHER);
      expect(resolveChannelFromDomain("evil-linkedin.com")).toBe(
        SourcingChannel.OTHER,
      );
    });

    it("matches exact domains and subdomains accurately", () => {
      expect(resolveChannelFromDomain("https://x.com/handle")).toBe(
        SourcingChannel.TWITTER_X,
      );
      expect(resolveChannelFromDomain("mobile.x.com")).toBe(
        SourcingChannel.TWITTER_X,
      );
      expect(resolveChannelFromDomain("careers.google.com")).toBe(
        SourcingChannel.GOOGLE_JOBS,
      );
      expect(resolveChannelFromDomain("https://www.linkedin.com/jobs")).toBe(
        SourcingChannel.LINKEDIN,
      );
      expect(
        resolveChannelFromDomain("https://joinhandshake.com/students"),
      ).toBe(SourcingChannel.HANDSHAKE);
      expect(resolveChannelFromDomain(null)).toBe(SourcingChannel.DIRECT);
    });
  });

  describe("interpolateEmailSubject", () => {
    it("preserves plain-text characters without HTML entity escaping while escaping HTML in body", () => {
      const subject = interpolateEmailSubject("Interview for {{role}}", {
        role: "R&D Engineer",
      });
      expect(subject).toBe("Interview for R&D Engineer");
      expect(subject).not.toContain("&amp;");

      const htmlBody = interpolateEmail("<p>{{role}}</p>", {
        role: "R&D <script>alert(1)</script>",
      });
      expect(htmlBody).toBe(
        "<p>R&amp;D &lt;script&gt;alert(1)&lt;/script&gt;</p>",
      );
    });

    it("strips CR/LF characters to prevent email header injection", () => {
      const subject = interpolateEmailSubject(
        "Interview for {{role}}\r\nBcc: attacker@evil.com",
        {
          role: "Backend\r\nLead",
        },
      );
      expect(subject).not.toMatch(/[\r\n]/);
      expect(subject).toContain("Backend");
      expect(subject).toContain("Lead");
    });
  });

  describe("hasPermission & formatPersonDisplayName sanity checks", () => {
    it("enforces role permissions and owner bypass", () => {
      expect(hasPermission(Role.ADMIN, "org:delete")).toBe(true);
      expect(hasPermission(Role.MEMBER, "job:create")).toBe(false);
      expect(hasPermission(Role.MEMBER, "org:delete", true)).toBe(true);
    });

    it("formats person display names respecting name order", () => {
      expect(
        formatPersonDisplayName(
          { firstName: "Tuấn", lastName: "Nguyễn Anh" },
          "LAST_FIRST",
        ),
      ).toBe("Nguyễn Anh Tuấn");
      expect(
        formatPersonDisplayName(
          { firstName: "Jane", lastName: "Doe" },
          "FIRST_LAST",
        ),
      ).toBe("Jane Doe");
    });
  });

  describe("jobApplicationFormConfigSchema & normalizeJobApplicationFormConfig", () => {
    it("normalizes null, legacy values, and choice question options cleanly", () => {
      expect(normalizeJobApplicationFormConfig(null)).toEqual(
        DEFAULT_JOB_APPLICATION_FORM_CONFIG,
      );

      const legacy = normalizeJobApplicationFormConfig({
        phone: "required",
        resume: "off",
        coverLetter: "optional",
        screeningQuestions: [
          {
            id: "q1",
            text: "Years of experience?",
            type: "text",
            required: true,
          },
          {
            id: "q2",
            text: "Broken choice",
            type: "single_choice",
            required: false,
            options: ["OnlyOne"],
          },
        ],
      });

      expect(legacy.phone).toBe("required");
      expect(legacy.resume).toBe("hidden");
      expect(legacy.coverLetter).toBe("optional");
      expect(legacy.screeningQuestions).toEqual([
        {
          id: "q1",
          text: "Years of experience?",
          type: "short_text",
          required: true,
        },
      ]);
    });

    it("rejects single_choice questions with fewer than 2 options", () => {
      const invalid = jobApplicationFormConfigSchema.safeParse({
        phone: "optional",
        resume: "required",
        coverLetter: "hidden",
        screeningQuestions: [
          {
            id: "q1",
            text: "Work mode?",
            type: "single_choice",
            required: true,
            options: ["Remote"],
          },
        ],
      });
      expect(invalid.success).toBe(false);
    });

    it("supports all 9 question types and validates date, url, number, and file answers", () => {
      const config = normalizeJobApplicationFormConfig({
        phone: "optional",
        resume: "required",
        coverLetter: "hidden",
        screeningQuestions: [
          { id: "q1", text: "Years?", type: "number", required: true },
          { id: "q2", text: "Start date?", type: "date", required: true },
          { id: "q3", text: "Portfolio?", type: "url", required: false },
          {
            id: "q4",
            text: "Certification PDF",
            type: "file_upload",
            required: false,
          },
        ],
      });
      expect(config.screeningQuestions.map((q) => q.type)).toEqual([
        "number",
        "date",
        "url",
        "file_upload",
      ]);

      expect(isValidDateOnlyString("2026-02-28")).toBe(true);
      expect(isValidDateOnlyString("2026-02-30")).toBe(false);
      expect(isValidDateOnlyString("25-11-2026")).toBe(false);

      expect(isValidHttpUrl("https://haihire.vn/portfolio")).toBe(true);
      expect(isValidHttpUrl("javascript:alert(1)")).toBe(false);

      expect(
        isScreeningFileAnswer({
          url: "tenants/org-1/screening-files/cert.pdf",
          fileName: "cert.pdf",
          mimeType: "application/pdf",
          size: 1024,
        }),
      ).toBe(true);
      expect(isScreeningFileAnswer("not-a-file")).toBe(false);

      const numSubmission = screeningAnswerSubmissionSchema.safeParse({
        questionId: "q1",
        answer: 5,
      });
      expect(numSubmission.success).toBe(true);
    });
  });

  describe("BYOK AI configuration & generation schemas", () => {
    it("validates multi-connection, optional custom baseUrl, and proxy routing schemas", () => {
      expect(
        createAiConnectionSchema.safeParse({
          name: "Primary Gemini",
          provider: "GEMINI",
          defaultModelId: "gemini-4-hydrogen",
          apiKey: "AIza-test",
        }).success,
      ).toBe(true);

      expect(
        createAiConnectionSchema.safeParse({
          name: "LiteLLM Proxy",
          provider: "OPENAI",
          defaultModelId: "gpt-6.2-sol",
          baseUrl: "https://proxy.example.com/v1",
          apiKey: "sk-proxy",
        }).success,
      ).toBe(true);

      expect(
        createAiConnectionSchema.safeParse({
          name: "Invalid Local Ollama",
          provider: "OPENAI_COMPATIBLE",
          defaultModelId: "llama3.1",
          baseUrl: "",
        }).success,
      ).toBe(false);

      expect(
        createAiConnectionSchema.safeParse({
          name: "Valid Ollama",
          provider: "OPENAI_COMPATIBLE",
          defaultModelId: "llama3.1",
          baseUrl: "http://localhost:11434/v1",
        }).success,
      ).toBe(true);

      const connId = "11111111-1111-4111-8111-111111111111";
      expect(
        updateAiPolicySchema.safeParse({
          isEnabled: true,
          autoScoreApplications: true,
          defaultRouteMode: "FAILOVER",
          defaultRouteTargets: [
            { connectionId: connId, modelId: "gpt-5-mini", weight: 2 },
          ],
        }).success,
      ).toBe(true);

      expect(
        updateAiFeatureRoutesSchema.safeParse({
          routes: [
            {
              feature: "APPLICATION_SCORING",
              isEnabled: true,
              mode: "LOAD_BALANCE",
              targets: [{ connectionId: connId, weight: 3 }],
            },
          ],
        }).success,
      ).toBe(true);

      expect(
        testAiConnectionSchema.safeParse({
          connectionId: connId,
          provider: "OPENAI",
          modelId: "gpt-4o-mini",
        }).success,
      ).toBe(true);

      const genParsed = generateScreeningQuestionsSchema.safeParse({
        title: "Senior Backend Engineer",
        description: "<p>NestJS and Postgres</p>",
        language: "en",
      });
      expect(genParsed.success).toBe(true);
    });
  });

  describe("Audit Log SSOT Registry", () => {
    it("registers every AUDIT_ACTIONS entry in AUDIT_ACTION_REGISTRY and derives sensitive actions", () => {
      for (const action of Object.values(AUDIT_ACTIONS)) {
        expect(AUDIT_ACTION_REGISTRY[action]).toBeDefined();
      }
      expect(AUDIT_ACTION_REGISTRY.AI_CONNECTION_CREATED.resource).toBe(
        AUDIT_RESOURCES.AI,
      );
      expect(SENSITIVE_AUDIT_ACTIONS.has(AUDIT_ACTIONS.AI_POLICY_UPDATED)).toBe(
        true,
      );
      expect(
        SENSITIVE_AUDIT_ACTIONS.has(AUDIT_ACTIONS.ROLE_PERMISSIONS_UPDATED),
      ).toBe(true);
      expect(inferAuditVerb("CUSTOM_WORKFLOW_CREATED")).toBe("CREATE");
      expect(inferAuditVerb("CUSTOM_WORKFLOW_DELETED")).toBe("DELETE");
      expect(inferAuditVerb("CUSTOM_WORKFLOW_UPDATED")).toBe("UPDATE");
    });
  });

  describe("Candidate phone validation & canonicalization", () => {
    it("strips letters and disallowed symbols while allowing optional leading + and visual separators", () => {
      expect(filterCandidatePhoneInput("abc+84 912-345.678@!")).toBe(
        "+84 912-345.678",
      );
      expect(filterCandidatePhoneInput("0912+345+678")).toBe("0912345678");
      expect(filterCandidatePhoneInput("+1 (415) 555-0192")).toBe(
        "+1 (415) 555-0192",
      );
    });

    it("parses valid phones into [+]digits and rejects invalid characters, unbalanced parens, or out-of-range length", () => {
      expect(parseCandidatePhone("")).toEqual({ value: null, invalid: false });
      expect(parseCandidatePhone("   ")).toEqual({
        value: null,
        invalid: false,
      });
      expect(parseCandidatePhone("+84 912-345.678")).toEqual({
        value: "+84912345678",
        invalid: false,
      });
      expect(parseCandidatePhone("+1 (415) 555-0192")).toEqual({
        value: "+14155550192",
        invalid: false,
      });
      expect(parseCandidatePhone("0912 345 678")).toEqual({
        value: "0912345678",
        invalid: false,
      });

      expect(parseCandidatePhone("0912abc678")).toEqual({
        value: null,
        invalid: true,
      });
      expect(parseCandidatePhone("0912+345678")).toEqual({
        value: null,
        invalid: true,
      });
      expect(parseCandidatePhone("(0912 345678")).toEqual({
        value: null,
        invalid: true,
      });
      expect(parseCandidatePhone("() 0912345678")).toEqual({
        value: null,
        invalid: true,
      });
      expect(parseCandidatePhone("123456")).toEqual({
        value: null,
        invalid: true,
      });
      expect(parseCandidatePhone("+1234567890123456")).toEqual({
        value: null,
        invalid: true,
      });

      expect(canonicalizeCandidatePhone("+84 912 345 678")).toBe(
        "+84912345678",
      );
      expect(canonicalizeCandidatePhone("bad-phone")).toBeNull();
      expect(isValidCandidatePhone("0901234567")).toBe(true);
      expect(isValidCandidatePhone("abc")).toBe(false);
    });

    it("enforces and transforms phone numbers in Zod candidate & application schemas", () => {
      expect(candidatePhoneSchema.parse("+84 912-345-678")).toBe(
        "+84912345678",
      );
      expect(candidatePhoneSchema.parse("")).toBe("");
      expect(candidatePhoneSchema.safeParse("abc").success).toBe(false);

      const cand = createCandidateSchema.safeParse({
        firstName: "An",
        lastName: "Le",
        email: "an@example.com",
        phone: "0912-345-678",
      });
      expect(cand.success).toBe(true);
      if (cand.success) {
        expect(cand.data.phone).toBe("0912345678");
      }

      const badCand = createCandidateSchema.safeParse({
        firstName: "An",
        lastName: "Le",
        email: "an@example.com",
        phone: "0912abc",
      });
      expect(badCand.success).toBe(false);

      const app = createApplicationSchema.safeParse({
        jobId: "job-1",
        firstName: "An",
        lastName: "Le",
        candidateEmail: "an@example.com",
        candidatePhone: "+1 (415) 555-0192",
      });
      expect(app.success).toBe(true);
      if (app.success) {
        expect(app.data.candidatePhone).toBe("+14155550192");
      }
    });

    it("validates email and organization slug helpers identically to backend schemas", () => {
      expect(isValidEmail("nguyen.thi.minh@example.com")).toBe(true);
      expect(isValidEmail("  user@example.com  ")).toBe(true);
      expect(isValidEmail("nguyen.thi.minh.52@example.com1")).toBe(false);
      expect(isValidEmail("invalid-email")).toBe(false);
      expect(isValidEmail("")).toBe(false);

      expect(isValidOrganizationSlug("acme-corp")).toBe(true);
      expect(isValidOrganizationSlug("a")).toBe(false);
      expect(isValidOrganizationSlug("Bad_Slug!")).toBe(false);
      expect(isValidOrganizationSlug("acme--corp")).toBe(false);
      expect(isValidOrganizationSlug("-acme-")).toBe(false);
      expect(ORG_SLUG_REGEX.test("acme-corp-2026")).toBe(true);

      expect(slugify("Công ty Cổ phần Đổi mới")).toBe(
        "cong-ty-co-phan-doi-moi",
      );
      expect(slugify("Senior Full-Stack Engineer")).toBe(
        "senior-full-stack-engineer",
      );
      expect(
        buildCareerJobSlug({
          id: "12345678-90ab-cdef-1234-567890abcdef",
          title: "Kỹ sư Phần mềm",
        }),
      ).toBe("ky-su-phan-mem-12345678");
      expect(
        buildCareerJobPath("acme-corp", {
          id: "12345678-90ab-cdef-1234-567890abcdef",
          title: "Product Designer",
        }),
      ).toBe("/careers/acme-corp/product-designer-12345678");
    });

    it("validates Wave 1 auth action and captchaToken schemas", () => {
      const regParsed = registerSchema.safeParse({
        firstName: "Jane",
        lastName: "Doe",
        email: "jane@example.com",
        password: "strong-password-123",
        acceptLegalTerms: true,
        captchaToken: "",
      });
      expect(regParsed.success).toBe(true);
      expect(
        regParsed.success ? regParsed.data.captchaToken : "FAIL",
      ).toBeUndefined();

      expect(
        forgotPasswordSchema.safeParse({
          email: "jane@example.com",
          captchaToken: "cf-token-123",
        }).success,
      ).toBe(true);

      expect(
        resetPasswordSchema.safeParse({
          token: "short",
          newPassword: "strong-password-123",
        }).success,
      ).toBe(false);

      expect(
        resetPasswordSchema.safeParse({
          token: "a-valid-token-at-least-16-chars",
          newPassword: "strong-password-123",
        }).success,
      ).toBe(true);

      expect(
        verifyEmailSchema.safeParse({
          token: "a-valid-token-at-least-16-chars",
        }).success,
      ).toBe(true);

      const applyParsed = publicApplySchema.safeParse({
        jobId: "12345678-90ab-4def-8234-567890abcdef",
        firstName: "Jane",
        lastName: "Doe",
        email: "jane@example.com",
        captchaToken: "",
      });
      expect(applyParsed.success).toBe(true);
      expect(
        applyParsed.success ? applyParsed.data.captchaToken : "FAIL",
      ).toBeUndefined();
    });

    it("validates Wave 2 compliance schemas (retention days & account deletion)", () => {
      expect(
        updateOrganizationSchema.safeParse({
          rejectedApplicationRetentionDays: 30,
        }).success,
      ).toBe(true);
      const coerced = updateOrganizationSchema.safeParse({
        rejectedApplicationRetentionDays: "60",
      });
      expect(coerced.success).toBe(true);
      expect(
        coerced.success ? coerced.data.rejectedApplicationRetentionDays : -1,
      ).toBe(60);
      expect(
        updateOrganizationSchema.safeParse({
          rejectedApplicationRetentionDays: 6,
        }).success,
      ).toBe(false);
      expect(
        updateOrganizationSchema.safeParse({
          rejectedApplicationRetentionDays: 366,
        }).success,
      ).toBe(false);
      expect(
        updateOrganizationSchema.safeParse({
          rejectedApplicationRetentionDays: 30.5,
        }).success,
      ).toBe(false);

      expect(deleteAccountSchema.safeParse({ password: "" }).success).toBe(
        false,
      );
      const delDefault = deleteAccountSchema.safeParse({
        password: "MyPassword123!",
      });
      expect(delDefault.success).toBe(true);
      expect(
        delDefault.success
          ? delDefault.data.purgeSoftDeletedOrganizations
          : null,
      ).toBe(false);
      const delConfirmed = deleteAccountSchema.safeParse({
        password: "MyPassword123!",
        purgeSoftDeletedOrganizations: true,
      });
      expect(delConfirmed.success).toBe(true);
      expect(
        delConfirmed.success
          ? delConfirmed.data.purgeSoftDeletedOrganizations
          : null,
      ).toBe(true);
    });
  });
});
