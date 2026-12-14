import { createTestEmailService } from "../test/helpers/service-factories";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { EMAIL_SHELL_MARKER } from "@haihire/shared";
import { EmailService, interpolate, DEFAULT_TEMPLATES } from "./email.service";
import { EmailTransporterFactory } from "./transporters/transporter.factory";
import { EncryptionService } from "../common/encryption.service";
import { env } from "../config/env";
import { createMockPrismaService } from "../test/helpers/prisma-composer-mock";

describe("EmailService", () => {
  let service: EmailService;
  let mockPrismaService: ReturnType<typeof createMockPrismaService>;
  let mockActivitiesService: { createActivity: ReturnType<typeof vi.fn> };
  let encryptionService: EncryptionService;

  beforeEach(async () => {
    encryptionService = new EncryptionService();
    mockActivitiesService = {
      createActivity: vi.fn().mockResolvedValue({ id: "act-1" }),
    };

    const inMemoryTemplates: Array<Record<string, unknown>> = [];
    const inMemorySettings: Array<Record<string, unknown>> = [];
    const inMemoryLogs: Array<Record<string, unknown>> = [];

    mockPrismaService = createMockPrismaService({
      emailTemplate: inMemoryTemplates,
      emailSetting: inMemorySettings,
      emailLog: inMemoryLogs,
      organization: [{ id: "org-1" }],
      candidate: [
        {
          id: "cand-123",
          organizationId: "org-test",
          email: "c123@example.com",
          deletedAt: null,
        },
        {
          id: "cand-999",
          organizationId: "org-test",
          email: "c999@example.com",
          deletedAt: null,
        },
        {
          id: "cand-retry",
          organizationId: "org-test",
          email: "retry@example.com",
          deletedAt: null,
        },
        {
          id: "cand-filter-1",
          organizationId: "org-test",
          email: "john@example.com",
          deletedAt: null,
        },
      ],
      application: [
        {
          id: "app-456",
          organizationId: "org-test",
          candidateId: "cand-123",
          jobId: "job-1",
        },
        {
          id: "app-888",
          organizationId: "org-test",
          candidateId: "cand-999",
          jobId: "job-1",
        },
        {
          id: "app-retry",
          organizationId: "org-test",
          candidateId: "cand-retry",
          jobId: "job-1",
        },
      ],
    });

    service = createTestEmailService(
      mockPrismaService as never,
      mockActivitiesService as never,
      encryptionService,
    );
    await service.updateSettings("org-test", { provider: "SIMULATED" });
  });

  describe("Variable Interpolation", () => {
    it("should interpolate template variables correctly", () => {
      const template =
        "Xin chào {{candidate_name}}, bạn ứng tuyển {{job_title}} tại {{company_name}}.";
      const vars = {
        candidate_name: "Nguyễn Văn A",
        job_title: "Kỹ sư phần mềm",
        company_name: "Tech Corp",
      };
      const result = interpolate(template, vars);
      expect(result).toBe(
        "Xin chào Nguyễn Văn A, bạn ứng tuyển Kỹ sư phần mềm tại Tech Corp.",
      );
    });

    it("should preserve unmapped variables gracefully", () => {
      const template =
        "Hello {{candidate_name}}, your code is {{unknown_var}}.";
      const vars = { candidate_name: "Alice" };
      const result = interpolate(template, vars);
      expect(result).toBe("Hello Alice, your code is {{unknown_var}}.");
    });
  });

  describe("Template Seeding and Retrieval", () => {
    it("should seed default templates if none exist for organization", async () => {
      const templates = await service.getTemplates("org-test");
      expect(templates.length).toBe(DEFAULT_TEMPLATES.length);
      expect(templates.some((t) => t.type === "APPLICATION_CONFIRMATION")).toBe(
        true,
      );
      expect(templates.some((t) => t.type === "INTERVIEW_INVITATION")).toBe(
        true,
      );
    });
  });

  describe("Send Email and Activity Logging", () => {
    it("should create email log and trigger candidate activity", async () => {
      const result = await service.sendEmail(
        {
          to: "candidate@example.com",
          recipientName: "Tran Van B",
          subject: "Thư mời phỏng vấn {{job_title}}",
          body: "<p>Kính mời bạn {{candidate_name}} tham gia phỏng vấn</p>",
          templateType: "INTERVIEW_INVITATION",
          candidateId: "cand-123",
          applicationId: "app-456",
          variables: {
            candidate_name: "Tran Van B",
            job_title: "Product Manager",
          },
        },
        "org-test",
        { id: "user-1", name: "Recruiter Alice" },
      );

      const sentLog = result as {
        status: string;
        recipientEmail: string;
        subject: string;
        body: string;
      };

      expect(sentLog.status).toBe("SIMULATED");
      expect(sentLog.recipientEmail).toBe("candidate@example.com");
      expect(sentLog.subject).toBe("Thư mời phỏng vấn Product Manager");
      expect(sentLog.body).toContain("Tran Van B");

      // Verify activity logged with authenticated manual sender actor
      expect(mockActivitiesService.createActivity).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: "org-test",
          candidateId: "cand-123",
          type: "EMAIL_SENT",
          actorId: "user-1",
          actorName: "Recruiter Alice",
          actorRole: "ADMIN",
        }),
      );
    });

    it("attributes automated flow emails to System even when display sender name or trigger user is provided", async () => {
      await service.updateSettings("org-test", {
        fromName: "Acme Recruiting Brand",
        fromEmail: "careers@acme.example",
      });
      mockActivitiesService.createActivity.mockClear();

      await service.executeSendEmail(
        {
          to: "candidate@example.com",
          recipientName: "Tran Van B",
          subject: "Application Confirmation",
          body: "<p>Thank you</p>",
          templateType: "APPLICATION_CONFIRMATION",
          candidateId: "cand-123",
          applicationId: "app-456",
          isAutomated: true,
        },
        "org-test",
        { id: "user-2", name: "Nguyen Recruiter", role: "RECRUITER" },
      );

      expect(mockActivitiesService.createActivity).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: "org-test",
          candidateId: "cand-123",
          type: "EMAIL_SENT",
          actorId: null,
          actorName: "System",
          actorRole: "SYSTEM",
        }),
      );

      mockActivitiesService.createActivity.mockClear();

      await service.executeSendEmail(
        {
          to: "candidate@example.com",
          recipientName: "Tran Van B",
          subject: "Manual Follow Up",
          body: "<p>Hi there</p>",
          candidateId: "cand-123",
          applicationId: "app-456",
          isAutomated: false,
        },
        "org-test",
        { id: "user-2", name: "Nguyen Recruiter", role: "RECRUITER" },
      );

      expect(mockActivitiesService.createActivity).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: "org-test",
          candidateId: "cand-123",
          type: "EMAIL_SENT",
          actorId: "user-2",
          actorName: "Nguyen Recruiter",
          actorRole: "RECRUITER",
        }),
      );
    });
  });

  describe("Organization delivery configuration", () => {
    const email = {
      to: "candidate@example.com",
      recipientName: "Candidate",
      subject: "Interview invitation",
      body: "Please confirm your availability.",
    };

    it("rejects a missing configuration before enqueueing recruitment email", async () => {
      const queue = {
        add: vi.fn().mockResolvedValue({ id: "unexpected-job" }),
      };
      const queuedService = createTestEmailService(
        mockPrismaService as never,
        mockActivitiesService as never,
        encryptionService,
        queue as never,
      );

      await expect(
        queuedService.sendEmail(email, "org-unconfigured"),
      ).rejects.toMatchObject({
        code: "EMAIL_SETTINGS_NOT_FOUND",
      });
      expect(queue.add).not.toHaveBeenCalled();
    });

    it.each(["SMTP", "RESEND", "SENDGRID", "UNKNOWN"])(
      "rejects incomplete or unsupported %s settings in the worker",
      async (provider) => {
        await service.updateSettings("org-test", {
          provider: provider as never,
        });
        const transporter = vi
          .spyOn(EmailTransporterFactory, "create")
          .mockReturnValue({
            send: vi
              .fn()
              .mockResolvedValue({ status: "FAILED", success: false }),
          });

        try {
          await expect(
            service.executeSendEmail(email, "org-test"),
          ).rejects.toMatchObject({
            code: "EMAIL_SETTINGS_INVALID",
          });
          expect(transporter).not.toHaveBeenCalled();
        } finally {
          transporter.mockRestore();
        }
      },
    );

    it("excludes system emails tagged with an organization ID from its logs", async () => {
      vi.spyOn(service, "getRawSystemEmailConfig").mockReturnValue({
        ...service.getRawSystemEmailConfig(),
        provider: "SIMULATED",
      });
      await service.sendSystemEmail({ ...email, organizationId: "org-test" });

      expect((await service.getLogs("org-test")).data).toEqual([]);
      expect((await service.getSystemLogs()).data).toHaveLength(1);
    });

    it("uses the organization's configured sender and credentials for recruitment email", async () => {
      await service.updateSettings("org-test", {
        provider: "RESEND",
        fromEmail: "recruiting@example.com",
        resendApiKey: "re_test_only",
      });
      const send = vi.fn().mockResolvedValue({ status: "SENT", success: true });
      const transporter = vi
        .spyOn(EmailTransporterFactory, "create")
        .mockReturnValue({ send });

      try {
        await expect(
          service.sendEmail(email, "org-test", {
            email: "personal@example.com",
          }),
        ).resolves.toMatchObject({
          scope: "ORGANIZATION",
          senderEmail: "recruiting@example.com",
        });
        expect(transporter).toHaveBeenCalledWith(
          expect.objectContaining({
            provider: "RESEND",
            resendApiKey: "re_test_only",
          }),
        );
        expect(send).toHaveBeenCalledOnce();
      } finally {
        transporter.mockRestore();
      }
    });
  });

  describe("Credentials Encryption and Masking", () => {
    it("should encrypt credentials when saving settings and return masked values", async () => {
      const updated = await service.updateSettings("org-test", {
        smtpHost: "smtp.example.com",
        smtpUser: "test@example.com",
        smtpPass: "SuperSecretPassword123",
        resendApiKey: "re_secret_key_456",
      });

      // Public view returned to client must be masked
      expect(updated?.smtpPass).toBe("••••••••••••••••");
      expect(updated?.resendApiKey).toBe("••••••••••••••••");

      // Internal dispatch settings should be decrypted
      const raw = await service.getRawSettings("org-test");
      expect(raw?.smtpPass).toBe("SuperSecretPassword123");
      expect(raw?.resendApiKey).toBe("re_secret_key_456");
    });
  });

  describe("Outbox Logs Pagination and Filtering", () => {
    it("should paginate logs correctly", async () => {
      // Create 3 logs
      for (let i = 1; i <= 3; i++) {
        await service.sendEmail(
          {
            to: `candidate${i}@example.com`,
            recipientName: `Candidate ${i}`,
            subject: `Subject ${i}`,
            body: `Body ${i}`,
          },
          "org-test",
        );
      }

      const paged = await service.getLogs("org-test", {
        page: 1,
        limit: 2,
      });

      expect(paged.total).toBe(3);
      expect(paged.page).toBe(1);
      expect(paged.limit).toBe(2);
      expect(paged.totalPages).toBe(2);
      expect(paged.data.length).toBe(2);
    });
  });

  describe("BullMQ Queue and EmailProcessor", () => {
    it("should enqueue email when emailQueue is provided", async () => {
      const mockQueue = {
        add: vi.fn().mockResolvedValue({ id: "job-123" }),
      };

      const queuedService = createTestEmailService(
        mockPrismaService as never,
        mockActivitiesService as never,
        encryptionService,
        mockQueue as never,
      );

      const result = await queuedService.sendEmail(
        {
          to: "queued@example.com",
          recipientName: "Queued Recipient",
          subject: "Asynchronous notification",
          body: "Hello async",
        },
        "org-test",
      );

      expect(mockQueue.add).toHaveBeenCalledWith(
        "send-email",
        expect.objectContaining({
          organizationId: "org-test",
        }),
        expect.objectContaining({
          attempts: 3,
        }),
      );
      expect(result).toEqual({
        id: "job-123",
        status: "QUEUED",
        message: "Email queued for delivery",
      });
    });
  });

  describe("System Email", () => {
    it("should retrieve masked system email configuration from env", () => {
      const config = service.getSystemEmailConfig();
      expect(config).toBeDefined();
      expect(config.provider).toBe(env.SYSTEM_EMAIL_PROVIDER);
      expect(config.fromName).toBe(
        env.SYSTEM_EMAIL_FROM_NAME || "HaiHire Platform",
      );
      expect(config.fromEmail).toBe(
        env.SYSTEM_EMAIL_FROM_EMAIL || "noreply@haihire.internal",
      );
    });

    const mockSimulatedConfig = {
      provider: "SIMULATED" as const,
      fromName: "HaiHire Platform",
      fromEmail: "noreply@haihire.internal",
      smtpHost: null,
      smtpPort: 587,
      smtpUser: null,
      smtpPass: null,
      resendApiKey: null,
      sendgridApiKey: null,
    };

    it("should send system email with simulated provider", async () => {
      vi.spyOn(service, "getRawSystemEmailConfig").mockReturnValue(
        mockSimulatedConfig,
      );

      const result = await service.sendSystemEmail({
        to: "user@example.com",
        recipientName: "New User",
        subject: "Welcome to HaiHire",
        body: "Hello and welcome to {{platform}}",
        variables: { platform: "HaiHire Platform" },
        organizationId: "org-1",
      });

      if (!("success" in result)) {
        throw new Error("Expected direct send result");
      }
      expect(result.success).toBe(true);
      expect(result.status).toBe("SIMULATED");
      expect(result.to).toBe("user@example.com");
      expect(result.from).toContain("HaiHire Platform");
      expect(result.subject).toBe("Welcome to HaiHire");
    });

    it("should send system test email", async () => {
      vi.spyOn(service, "getRawSystemEmailConfig").mockReturnValue(
        mockSimulatedConfig,
      );
      vi.spyOn(service, "getSystemEmailConfig").mockReturnValue(
        mockSimulatedConfig,
      );

      const result = await service.sendSystemTestEmail({
        to: "admin@example.com",
      });

      if (!("success" in result)) {
        throw new Error("Expected direct send result");
      }
      expect(result.success).toBe(true);
      expect(result.status).toBe("SIMULATED");
      expect(result.to).toBe("admin@example.com");
      expect(result.subject).toContain("[System Test]");
    });

    it("should retrieve system logs with pagination", async () => {
      const logs = await service.getSystemLogs();
      expect(logs).toBeDefined();
      expect(logs.data).toBeInstanceOf(Array);
      expect(logs.page).toBe(1);
      expect(logs.limit).toBe(20);
    });
  });

  describe("EmailTransporterFactory", () => {
    it("should instantiate SimulatedTransporter for SIMULATED provider", () => {
      const transporter = EmailTransporterFactory.create({
        provider: "SIMULATED",
        fromName: "Test",
        fromEmail: "test@example.com",
      });
      expect(transporter).toBeDefined();
    });

    it("should instantiate SmtpTransporter for SMTP provider", () => {
      const transporter = EmailTransporterFactory.create({
        provider: "SMTP",
        fromName: "Test",
        fromEmail: "test@example.com",
        smtpHost: "smtp.example.com",
        smtpPort: 587,
        smtpUser: "user",
        smtpPass: "pass",
      });
      expect(transporter).toBeDefined();
    });

    it("should instantiate ResendTransporter for RESEND provider", () => {
      const transporter = EmailTransporterFactory.create({
        provider: "RESEND",
        fromName: "Test",
        fromEmail: "test@example.com",
        resendApiKey: "re_12345678",
      });
      expect(transporter).toBeDefined();
    });

    it("should instantiate SendGridTransporter for SENDGRID provider", () => {
      const transporter = EmailTransporterFactory.create({
        provider: "SENDGRID",
        fromName: "Test",
        fromEmail: "test@example.com",
        sendgridApiKey: "SG.12345678",
      });
      expect(transporter).toBeDefined();
    });
  });

  describe("SMTP SSRF Protection and Host Validation (H-03)", () => {
    it("should reject updating email settings with loopback host (127.0.0.1)", async () => {
      await expect(
        service.updateSettings("org-1", {
          provider: "SMTP",
          smtpHost: "127.0.0.1",
        }),
      ).rejects.toThrow("Invalid SMTP host");
    });

    it("should reject updating email settings with localhost", async () => {
      const originalAllowed = env.SMTP_ALLOWED_PRIVATE_HOSTS;
      (
        env as { SMTP_ALLOWED_PRIVATE_HOSTS: string | undefined }
      ).SMTP_ALLOWED_PRIVATE_HOSTS = "";
      try {
        await expect(
          service.updateSettings("org-1", {
            provider: "SMTP",
            smtpHost: "localhost",
          }),
        ).rejects.toThrow("Invalid SMTP host");
      } finally {
        (
          env as { SMTP_ALLOWED_PRIVATE_HOSTS: string | undefined }
        ).SMTP_ALLOWED_PRIVATE_HOSTS = originalAllowed;
      }
    });

    it("should reject updating email settings with cloud metadata IP (169.254.169.254)", async () => {
      await expect(
        service.updateSettings("org-1", {
          provider: "SMTP",
          smtpHost: "169.254.169.254",
        }),
      ).rejects.toThrow("Invalid SMTP host");
    });

    it("should reject updating email settings with internal non-FQDN host", async () => {
      await expect(
        service.updateSettings("org-1", {
          provider: "SMTP",
          smtpHost: "backend.internal",
        }),
      ).rejects.toThrow("Invalid SMTP host");
    });

    it("should reject SmtpTransporter send() when host is private or loopback", async () => {
      const transporter = EmailTransporterFactory.create({
        provider: "SMTP",
        fromName: "Test",
        fromEmail: "test@example.com",
        smtpHost: "127.0.0.1",
        smtpPort: 587,
        smtpUser: "user",
        smtpPass: "pass",
      });

      const result = await transporter.send({
        from: "Test <test@example.com>",
        to: "candidate@example.com",
        subject: "Test",
        html: "<p>Hello</p>",
      });

      expect(result.success).toBe(false);
      expect(result.status).toBe("FAILED");
      expect(result.error).toContain("SMTP destination rejected");
    });
  });

  describe("Anti-XSS Email Template Interpolation", () => {
    it("should strictly HTML-escape malicious script tags in interpolated variables", () => {
      const template = "Xin chào {{candidate_name}}, cảm ơn bạn!";
      const variables = {
        candidate_name: "<script>alert('xss')</script>",
      };
      const rendered = interpolate(template, variables);
      expect(rendered).not.toContain("<script>");
      expect(rendered).toContain(
        "&lt;script&gt;alert(&#039;xss&#039;)&lt;/script&gt;",
      );
    });

    it("should escape quotes, ampersands and angle brackets in variables", () => {
      const template =
        "<a href='{{interview_link}}'>Tham gia: {{company_name}}</a>";
      const variables = {
        interview_link: "https://meet.google.com/abc?x=1&y=2",
        company_name: 'Tech "Giants" & Co',
      };
      const rendered = interpolate(template, variables);
      expect(rendered).toContain("https://meet.google.com/abc?x=1&amp;y=2");
      expect(rendered).toContain("Tech &quot;Giants&quot; &amp; Co");
    });
  });

  describe("Characterization: Provider Failures & Error Handling", () => {
    it("should log FAILED status when provider returns an error response without throwing", async () => {
      vi.spyOn(EmailTransporterFactory, "create").mockReturnValueOnce({
        send: vi.fn().mockResolvedValue({
          success: false,
          status: "FAILED",
          error: "SMTP server refused connection: 554 Transaction failed",
        }),
      });

      const result = await service.sendEmail(
        {
          to: "failed@example.com",
          recipientName: "Failed Recipient",
          subject: "Test Failure",
          body: "This should fail gracefully",
        },
        "org-test",
      );

      const log = result as { status: string; errorMessage: string };
      expect(log.status).toBe("FAILED");
      expect(log.errorMessage).toContain("554 Transaction failed");
    });

    it("should catch underlying transporter network errors non-throwing in ResendTransporter", async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error("ECONNRESET"));

      try {
        const transporter = EmailTransporterFactory.create({
          provider: "RESEND",
          fromName: "Test",
          fromEmail: "test@example.com",
          resendApiKey: "re_fake_api_key",
        });

        const res = await transporter.send({
          from: "test@example.com",
          to: "recipient@example.com",
          subject: "Network Failure Test",
          html: "<p>Hello</p>",
        });

        expect(res.success).toBe(false);
        expect(res.status).toBe("FAILED");
        expect(res.error).toContain("ECONNRESET");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe("Characterization: Encryption Edge Cases", () => {
    it("should throw a descriptive error when decrypting corrupted ciphertext", () => {
      expect(() => encryptionService.decrypt("corrupt-invalid-data")).toThrow(
        /Invalid encrypted payload format/,
      );
    });

    it("should preserve existing encrypted credentials when masked dots are submitted", async () => {
      await service.updateSettings("org-test", {
        smtpPass: "SuperSecretOriginalPass123!",
      });

      // Submit masked dots back (standard frontend form behavior)
      await service.updateSettings("org-test", {
        smtpPass: "••••••••••••••••",
      });

      const raw = await service.getRawSettings("org-test");
      expect(raw?.smtpPass).toBe("SuperSecretOriginalPass123!");
    });
  });

  describe("Characterization: Template Edge Cases & Fallbacks", () => {
    it("should preserve unmatched placeholders when template variables are missing", () => {
      const template = "Welcome {{candidate_name}}! Next step: {{next_step}}.";
      const rendered = interpolate(template, { candidate_name: "Bao" });
      expect(rendered).toBe("Welcome Bao! Next step: {{next_step}}.");
    });

    it("should automatically seed and return default template when querying a new org", async () => {
      const template = await service.getTemplateByType(
        "org-brand-new",
        "APPLICATION_CONFIRMATION",
      );

      expect(template).toBeDefined();
      expect(template?.type).toBe("APPLICATION_CONFIRMATION");
      expect(template?.subject).toBeDefined();
      expect(template?.variables).toBeInstanceOf(Array);
    });
  });

  describe("Characterization: BullMQ Integration & Idempotency", () => {
    it("should generate deterministic jobId with org, template, candidate, and time bucket", async () => {
      const mockQueue = {
        add: vi.fn().mockResolvedValue({ id: "job-det-123" }),
      };

      const queuedService = createTestEmailService(
        mockPrismaService as never,
        mockActivitiesService as never,
        encryptionService,
        mockQueue as never,
      );

      await queuedService.queueEmail(
        {
          to: "applicant@example.com",
          recipientName: "Test Applicant",
          candidateId: "cand-999",
          applicationId: "app-888",
          templateType: "INTERVIEW_INVITATION",
          subject: "Interview Invitation",
          body: "Please attend your interview",
        },
        "org-test",
      );

      expect(mockQueue.add).toHaveBeenCalledWith(
        "send-email",
        expect.any(Object),
        expect.objectContaining({
          jobId: expect.stringMatching(/^email-[a-f0-9]{64}$/),
          attempts: 3,
          backoff: {
            type: "exponential",
            delay: 1000,
          },
        }),
      );
    });

    it("should fall back gracefully to synchronous delivery when emailQueue fails", async () => {
      const failingQueue = {
        add: vi.fn().mockRejectedValue(new Error("Redis Out of Memory")),
      };

      const fallbackService = createTestEmailService(
        mockPrismaService as never,
        mockActivitiesService as never,
        encryptionService,
        failingQueue as never,
      );

      const result = await fallbackService.sendEmail(
        {
          to: "fallback@example.com",
          recipientName: "Fallback Candidate",
          subject: "Sync Fallback Subject",
          body: "Delivered synchronously despite queue crash",
        },
        "org-test",
      );

      const log = result as {
        status: string;
        recipientEmail: string;
        subject: string;
      };
      expect(log.status).toBe("SIMULATED");
      expect(log.recipientEmail).toBe("fallback@example.com");
      expect(log.subject).toBe("Sync Fallback Subject");
    });

    it("BUG-17: enqueues distinct jobIds for different subjects/variables with removeOnFail and deduplicates retry logs", async () => {
      const mockQueue = {
        add: vi.fn().mockResolvedValue({ id: "job-det-next" }),
      };

      const queuedService = createTestEmailService(
        mockPrismaService as never,
        mockActivitiesService as never,
        encryptionService,
        mockQueue as never,
      );

      await queuedService.sendEmail(
        {
          to: "applicant@example.com",
          recipientName: "Test Applicant",
          candidateId: "cand-999",
          applicationId: "app-888",
          templateType: "INTERVIEW_INVITATION",
          subject: "Interview Round 1",
          body: "Round 1 invite",
          variables: { interview_date: "2026-10-20" },
        },
        "org-test",
      );
      await queuedService.sendEmail(
        {
          to: "applicant@example.com",
          recipientName: "Test Applicant",
          candidateId: "cand-999",
          applicationId: "app-888",
          templateType: "INTERVIEW_INVITATION",
          subject: "Interview Round 2",
          body: "Round 2 invite",
          variables: { interview_date: "2026-10-25" },
        },
        "org-test",
      );

      const firstOpts = mockQueue.add.mock.calls[0]?.[2] as {
        jobId: string;
        removeOnFail?: boolean;
      };
      const secondOpts = mockQueue.add.mock.calls[1]?.[2] as {
        jobId: string;
        removeOnFail?: boolean;
      };
      expect(firstOpts.removeOnFail).toBe(true);
      expect(secondOpts.removeOnFail).toBe(true);
      expect(firstOpts.jobId).not.toBe(secondOpts.jobId);

      // Simulate retry after initial FAILED attempt: should update existing FAILED EmailLog in place
      const sendSpy = vi
        .spyOn(EmailTransporterFactory, "create")
        .mockReturnValueOnce({
          send: vi
            .fn()
            .mockResolvedValue({ status: "FAILED", error: "Temporary 421" }),
        })
        .mockReturnValueOnce({
          send: vi.fn().mockResolvedValue({ status: "SENT" }),
        });

      try {
        await service.executeSendEmail(
          {
            to: "retry@example.com",
            recipientName: "Retry Candidate",
            candidateId: "cand-retry",
            applicationId: "app-retry",
            subject: "Retry Subject",
            body: "<p>Retry body</p>",
          },
          "org-test",
        );
        await service.executeSendEmail(
          {
            to: "retry@example.com",
            recipientName: "Retry Candidate",
            candidateId: "cand-retry",
            applicationId: "app-retry",
            subject: "Retry Subject",
            body: "<p>Retry body</p>",
          },
          "org-test",
        );

        const logs = await service.getLogs("org-test", {
          candidateId: "cand-retry",
        });
        expect(logs.data).toHaveLength(1);
        expect(logs.data[0]?.status).toBe("SENT");
        expect(mockActivitiesService.createActivity).toHaveBeenCalledTimes(1);
      } finally {
        sendSpy.mockRestore();
      }
    });
  });

  describe("Sub-services and Facade Coverage Augmentation", () => {
    it("should be idempotent when seedDefaultTemplates is called multiple times", async () => {
      const firstRun = await service.seedDefaultTemplates(
        "org-idempotent-test",
      );
      const secondRun = await service.seedDefaultTemplates(
        "org-idempotent-test",
      );
      expect(firstRun.length).toBe(secondRun.length);
      const allTemplates = await service.getTemplates("org-idempotent-test");
      expect(allTemplates.length).toBe(firstRun.length);
    });

    it("should update an existing template with new subject and body", async () => {
      await service.seedDefaultTemplates("org-test");
      const updated = await service.updateTemplate(
        "org-test",
        "APPLICATION_CONFIRMATION",
        {
          subject: "Custom Confirmation Subject",
          body: "<p>Custom confirmation body</p>",
          enabled: false,
        },
      );

      expect(updated).toBeDefined();
      expect(updated.subject).toBe("Custom Confirmation Subject");
      expect(updated.body).toBe("<p>Custom confirmation body</p>");
      expect(updated.enabled).toBe(false);
    });

    it("should send org test email successfully", async () => {
      const result = await service.sendTestEmail(
        { to: "tester@example.com" },
        "org-test",
      );

      expect(result).toBeDefined();
      expect((result as { status: string }).status).toBe("SIMULATED");
    });

    it("should filter organization logs by candidateId, status, and search query", async () => {
      await service.sendEmail(
        {
          to: "john@example.com",
          recipientName: "John Doe",
          subject: "Offer Letter",
          body: "Congratulations",
          candidateId: "cand-filter-1",
        },
        "org-test",
      );

      const filteredByCandidate = await service.getLogs("org-test", {
        candidateId: "cand-filter-1",
        status: "SIMULATED",
        search: "Offer",
      });

      expect(filteredByCandidate.data.length).toBeGreaterThanOrEqual(1);
      expect(filteredByCandidate.data[0]?.candidateName).toBe("John Doe");
    });

    it("should filter system logs by status and search query", async () => {
      vi.spyOn(service, "getRawSystemEmailConfig").mockReturnValue({
        provider: "SIMULATED",
        fromName: "HaiHire Platform",
        fromEmail: "noreply@haihire.internal",
        smtpHost: null,
        smtpPort: 587,
        smtpUser: null,
        smtpPass: null,
        resendApiKey: null,
        sendgridApiKey: null,
      });

      await service.sendSystemEmail({
        to: "system-user@example.com",
        recipientName: "System User",
        subject: "Welcome System Notification",
        body: "Hello System User",
      });

      const filtered = await service.getSystemLogs({
        status: "SIMULATED",
        search: "Welcome",
      });

      expect(filtered.data).toBeDefined();
      expect(filtered.total).toBeGreaterThanOrEqual(1);

      // Also verify executeSendSystemEmail directly
      const direct = await service.executeSendSystemEmail({
        to: "direct-system@example.com",
        subject: "Direct System Email",
        body: "Direct Body",
      });
      expect(direct.success).toBe(true);
    });

    it("supports direct NestJS DI constructor instantiation", async () => {
      const {
        EmailDispatchService,
        EmailTemplatesService,
        EmailSettingsService,
        EmailSystemService,
      } = await import("./services");

      const settings = new EmailSettingsService(
        mockPrismaService as never,
        encryptionService,
      );
      const templates = new EmailTemplatesService(
        mockPrismaService as never,
        settings,
      );
      const system = new EmailSystemService(
        mockPrismaService as never,
        encryptionService,
      );
      const dispatch = new EmailDispatchService(
        mockPrismaService as never,
        mockActivitiesService as never,
        settings,
      );

      const diService = new EmailService(dispatch, templates, settings, system);

      expect(diService).toBeDefined();
      const config = diService.getSystemEmailConfig();
      expect(config).toBeDefined();
      await expect(
        diService.resolveFlowTemplate("org-no-flows", "APPLICATION_RECEIVED"),
      ).resolves.toBeUndefined();
    });
  });

  describe("Multi-Template Library, Protected System Templates & Email Flows", () => {
    it("marks initial seeded templates as isSystem=true and creates custom non-system duplicates of same category", async () => {
      const initial = await service.getTemplates("org-flow");
      expect(initial).toHaveLength(DEFAULT_TEMPLATES.length);
      expect(initial.every((tpl) => tpl.isSystem)).toBe(true);

      const round2 = await service.createTemplate("org-flow", {
        name: "Mời phỏng vấn vòng 2",
        type: "INTERVIEW_INVITATION",
        subject: "Mời phỏng vấn Technical - {{job_title}}",
        body: "<p>Xin chào {{candidate_name}}, hẹn gặp lúc {{interview_time}}.</p>",
        enabled: true,
      });

      expect(round2.isSystem).toBe(false);
      expect(round2.type).toBe("INTERVIEW_INVITATION");
      expect(round2.variables).toContain("job_title");
      expect(round2.variables).toContain("interview_time");

      const all = await service.getTemplates("org-flow");
      expect(all).toHaveLength(DEFAULT_TEMPLATES.length + 1);
      expect(
        all.filter((tpl) => tpl.type === "INTERVIEW_INVITATION"),
      ).toHaveLength(2);
    });

    it("duplicates a template as isSystem=false and updates template fields by ID", async () => {
      const initial = await service.getTemplates("org-dup");
      const offerTpl = initial.find((tpl) => tpl.type === "OFFER")!;

      const copy = await service.duplicateTemplate("org-dup", offerTpl.id, {
        name: "Offer Senior Track",
      });
      expect(copy.isSystem).toBe(false);
      expect(copy.name).toBe("Offer Senior Track");
      expect(copy.type).toBe("OFFER");

      const updated = await service.updateTemplate("org-dup", copy.id, {
        name: "Offer Principal Track",
        enabled: false,
      });
      expect(updated.name).toBe("Offer Principal Track");
      expect(updated.enabled).toBe(false);
    });

    it("blocks deleting isSystem templates with EMAIL_TEMPLATE_SYSTEM_PROTECTED", async () => {
      const initial = await service.getTemplates("org-prot");
      const systemTpl = initial.find((tpl) => tpl.isSystem)!;

      await expect(
        service.deleteTemplate("org-prot", systemTpl.id),
      ).rejects.toMatchObject({
        code: "EMAIL_TEMPLATE_SYSTEM_PROTECTED",
      });
    });

    it("deletes custom template safely and unassigns + disables bound email flows", async () => {
      const custom = await service.createTemplate("org-del", {
        name: "Custom Offer",
        type: "OFFER",
        subject: "Offer {{job_title}}",
        body: "<p>Welcome {{candidate_name}}</p>",
        enabled: true,
      });

      const updatedFlow = await service.updateFlow(
        "org-del",
        "APPLICATION_OFFER",
        {
          templateId: custom.id,
          enabled: true,
        },
      );
      expect(updatedFlow.templateId).toBe(custom.id);
      expect(updatedFlow.enabled).toBe(true);

      const res = await service.deleteTemplate("org-del", custom.id);
      expect(res).toEqual({ deleted: true, id: custom.id });

      const flowsAfter = await service.getFlows("org-del");
      const offerFlow = flowsAfter.find(
        (f) => f.flowKey === "APPLICATION_OFFER",
      );
      expect(offerFlow?.templateId).toBeNull();
      expect(offerFlow?.enabled).toBe(false);
    });

    it("resolves flow bindings, disabled states, cross-org safety, and override templateId", async () => {
      const customReject = await service.createTemplate("org-res", {
        name: "Custom Soft Reject",
        type: "REJECTION",
        subject: "Cảm ơn {{candidate_name}}",
        body: "<p>Giữ kết nối</p>",
        enabled: true,
      });
      const disabledTpl = await service.createTemplate("org-res", {
        name: "Disabled Offer",
        type: "OFFER",
        subject: "Disabled",
        body: "<p>Disabled</p>",
        enabled: false,
      });
      const otherOrgTpl = await service.createTemplate("org-other", {
        name: "Other Org Template",
        type: "OFFER",
        subject: "Other",
        body: "<p>Other</p>",
        enabled: true,
      });

      // Newly seeded flows default to disabled (opt-in) with default system template pre-bound
      const initialFlows = await service.getFlows("org-res");
      expect(initialFlows).toHaveLength(4);
      expect(initialFlows.every((flow) => flow.enabled === false)).toBe(true);
      expect(
        initialFlows.every((flow) =>
          Boolean(flow.templateId && flow.template?.isSystem),
        ),
      ).toBe(true);

      // Default disabled flow suppresses automated dispatch until explicitly enabled
      expect(
        await service.resolveFlowTemplate("org-res", "APPLICATION_REJECTED"),
      ).toBeUndefined();

      // Explicit override resolves custom template even when the flow itself is disabled
      const resolvedOverride = await service.resolveFlowTemplate(
        "org-res",
        "APPLICATION_REJECTED",
        customReject.id,
      );
      expect(resolvedOverride?.id).toBe(customReject.id);

      // Enabling the bound flow resolves the assigned system template
      await service.updateFlow("org-res", "APPLICATION_REJECTED", {
        enabled: true,
      });
      const resolvedDefault = await service.resolveFlowTemplate(
        "org-res",
        "APPLICATION_REJECTED",
      );
      expect(resolvedDefault?.type).toBe("REJECTION");
      expect(resolvedDefault?.isSystem).toBe(true);

      // Disabled or cross-org override returns undefined
      expect(
        await service.resolveFlowTemplate(
          "org-res",
          "APPLICATION_REJECTED",
          disabledTpl.id,
        ),
      ).toBeUndefined();
      expect(
        await service.resolveFlowTemplate(
          "org-res",
          "APPLICATION_REJECTED",
          otherOrgTpl.id,
        ),
      ).toBeUndefined();

      // Enabling then disabling a flow controls default dispatch
      await service.updateFlow("org-res", "APPLICATION_RECEIVED", {
        enabled: true,
      });
      expect(
        await service.resolveFlowTemplate("org-res", "APPLICATION_RECEIVED"),
      ).toBeDefined();
      await service.updateFlow("org-res", "APPLICATION_RECEIVED", {
        enabled: false,
      });
      expect(
        await service.resolveFlowTemplate("org-res", "APPLICATION_RECEIVED"),
      ).toBeUndefined();

      // Cannot bind template from another org
      await expect(
        service.updateFlow("org-res", "APPLICATION_OFFER", {
          templateId: otherOrgTpl.id,
        }),
      ).rejects.toMatchObject({ code: "EMAIL_TEMPLATE_NOT_FOUND" });

      // Cannot bind template of a mismatched category to a flow
      const enabledOfferTpl = await service.createTemplate("org-res", {
        name: "Enabled Offer",
        type: "OFFER",
        subject: "Offer",
        body: "<p>Offer</p>",
        enabled: true,
      });
      await expect(
        service.updateFlow("org-res", "INTERVIEW_SCHEDULED", {
          templateId: enabledOfferTpl.id,
        }),
      ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

      // Override templateId with mismatched category returns undefined
      expect(
        await service.resolveFlowTemplate(
          "org-res",
          "APPLICATION_REJECTED",
          enabledOfferTpl.id,
        ),
      ).toBeUndefined();

      // Re-categorizing a custom template unassigns and disables incompatible bound flows
      await service.updateFlow("org-res", "APPLICATION_REJECTED", {
        templateId: customReject.id,
        enabled: true,
      });
      await service.updateTemplate("org-res", customReject.id, {
        type: "OFFER",
      });
      const flowsAfterRecategorize = await service.getFlows("org-res");
      const rejFlowAfterRecategorize = flowsAfterRecategorize.find(
        (f) => f.flowKey === "APPLICATION_REJECTED",
      );
      expect(rejFlowAfterRecategorize?.templateId).toBeNull();
      expect(rejFlowAfterRecategorize?.enabled).toBe(false);
    });

    it("stores templateId and templateName snapshot in email logs", async () => {
      await service.updateSettings("org-log", { provider: "SIMULATED" });
      const created = await service.createTemplate("org-log", {
        name: "Technical Invite Template",
        type: "INTERVIEW_INVITATION",
        subject: "Invite {{candidate_name}}",
        body: "<p>Hello</p>",
        enabled: true,
      });

      await service.sendEmail(
        {
          to: "candidate@example.com",
          recipientName: "Nguyen Van C",
          subject: created.subject,
          body: created.body,
          templateId: created.id,
          templateName: created.name,
          templateType: created.type,
        },
        "org-log",
      );

      const logs = await service.getLogs("org-log");
      expect(logs.data[0]?.templateId).toBe(created.id);
      expect(logs.data[0]?.templateName).toBe("Technical Invite Template");
    });

    it("rejects cross-tenant candidateId or applicationId in sendEmail and executeSendEmail", async () => {
      await service.updateSettings("org-sender", { provider: "SIMULATED" });
      await mockPrismaService.candidate.create({
        data: {
          id: "cand-foreign",
          organizationId: "org-victim",
          email: "victim@example.com",
          firstName: "Victim",
          lastName: "User",
          deletedAt: null,
        },
      });
      await mockPrismaService.application.create({
        data: {
          id: "app-foreign",
          organizationId: "org-victim",
          candidateId: "cand-foreign",
          jobId: "job-foreign",
          stage: "APPLIED",
        },
      });

      await expect(
        service.sendEmail(
          {
            to: "victim@example.com",
            recipientName: "Victim",
            subject: "Hi",
            body: "<p>Hi</p>",
            candidateId: "cand-foreign",
          },
          "org-sender",
        ),
      ).rejects.toMatchObject({ code: "CANDIDATE_NOT_FOUND" });

      await expect(
        service.executeSendEmail(
          {
            to: "victim@example.com",
            recipientName: "Victim",
            subject: "Hi",
            body: "<p>Hi</p>",
            applicationId: "app-foreign",
          },
          "org-sender",
        ),
      ).rejects.toMatchObject({ code: "APPLICATION_NOT_FOUND" });

      expect(mockActivitiesService.createActivity).not.toHaveBeenCalled();
    });

    it("uses plain-text header-safe subject interpolation in EmailSystemService (L-02)", async () => {
      const { EmailSystemService } = await import("./services");
      const sendSpy = vi
        .spyOn(EmailTransporterFactory, "create")
        .mockReturnValue({
          send: vi.fn().mockResolvedValue({ status: "SENT" }),
        } as never);

      const systemService = new EmailSystemService(
        mockPrismaService as never,
        encryptionService,
      );

      await systemService.executeSendSystemEmail({
        to: "candidate@example.com",
        recipientName: "R&D Candidate",
        subject: "Invite to O'Brien & Co\r\nBcc: evil@attacker.com",
        body: "<p>Welcome {{name}}</p>",
        variables: { name: "<script>O'Brien & Co</script>" },
      });

      expect(sendSpy).toHaveBeenCalledTimes(1);
      const sentMail = sendSpy.mock.results[0]?.value as {
        send: ReturnType<typeof vi.fn>;
      };
      const payload = sentMail.send.mock.calls[0]?.[0] as {
        subject: string;
        html: string;
      };
      expect(payload.subject).toBe(
        "Invite to O'Brien & Co Bcc: evil@attacker.com",
      );
      expect(payload.subject).not.toContain("&#039;");
      expect(payload.subject).not.toContain("&amp;");
      expect(payload.subject).not.toMatch(/[\r\n]/);
      expect(payload.html).toContain(
        "&lt;script&gt;O&#039;Brien &amp; Co&lt;/script&gt;",
      );

      sendSpy.mockRestore();
    });

    it("wraps rendered emails in EMAIL_SHELL_MARKER, escapes test-email metadata, and redacts join tokens in EmailLog", async () => {
      const { EmailSystemService } = await import("./services");
      const sentPayloads: Array<{ subject: string; html: string }> = [];
      const sendSpy = vi
        .spyOn(EmailTransporterFactory, "create")
        .mockImplementation(() => ({
          send: vi.fn().mockImplementation(async (p) => {
            sentPayloads.push({ subject: p.subject, html: p.html });
            return { success: true, status: "SENT" as const, messageId: "m-1" };
          }),
        }));

      try {
        const systemService = new EmailSystemService(
          mockPrismaService as never,
          encryptionService,
        );

        const inviteResult = await systemService.executeSendSystemEmail({
          to: "teammate@example.com",
          recipientName: "Teammate",
          subject: "Invite",
          body: '<p><a href="https://haihire.tun.io.vn/auth/join/secret-hex-token-123">Accept</a></p>',
        });

        expect(sentPayloads[0]?.html).toContain(EMAIL_SHELL_MARKER);
        expect(sentPayloads[0]?.html).toContain(
          "https://haihire.tun.io.vn/auth/join/secret-hex-token-123",
        );

        const createdLog = await mockPrismaService.emailLog.findFirst({
          where: { id: inviteResult.logId ?? undefined },
        });
        expect(createdLog?.body).toContain(EMAIL_SHELL_MARKER);
        expect(createdLog?.body).toContain("/auth/join/[REDACTED]");
        expect(createdLog?.body).not.toContain("secret-hex-token-123");

        await systemService.sendSystemTestEmail(
          { to: "ops@example.com" },
          {
            provider: "SIMULATED",
            fromName: 'Platform <script>alert("x")</script>',
            fromEmail: "noreply@haihire.internal",
            smtpHost: null,
            smtpPort: 587,
            smtpUser: null,
            smtpPass: null,
            resendApiKey: null,
            sendgridApiKey: null,
          },
        );
        expect(sentPayloads[1]?.html).toContain(EMAIL_SHELL_MARKER);
        expect(sentPayloads[1]?.html).not.toContain("<script>");
        expect(sentPayloads[1]?.html).toContain(
          "Platform &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
        );
      } finally {
        sendSpy.mockRestore();
      }
    });

    it("uses atomic upsert on EmailSettingsService.getSettings and transactional lock + skipDuplicates on seedDefaultTemplates (H-07)", async () => {
      const upsertSpy = vi.spyOn(mockPrismaService.emailSetting, "upsert");
      const [s1, s2] = await Promise.all([
        service.getSettings("org-concurrent-email"),
        service.getSettings("org-concurrent-email"),
      ]);
      expect(upsertSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
      expect(s1?.organizationId).toBe("org-concurrent-email");
      expect(s2?.organizationId).toBe("org-concurrent-email");

      const txSpy = vi.spyOn(mockPrismaService, "$transaction");
      const executeRawSpy = vi.spyOn(mockPrismaService, "$executeRaw");
      const createManySpy = vi.spyOn(
        mockPrismaService.emailTemplate,
        "createMany",
      );
      const tpls = await service.seedDefaultTemplates("org-concurrent-tpl");
      expect(txSpy).toHaveBeenCalled();
      expect(executeRawSpy).toHaveBeenCalledTimes(1);
      expect(createManySpy).toHaveBeenCalledWith(
        expect.objectContaining({ skipDuplicates: true }),
      );
      expect(tpls).toHaveLength(DEFAULT_TEMPLATES.length);

      // Concurrent first-access P2002 on empty-update upsert falls back to reading the winning row
      await service.getSettings("org-race-read");
      upsertSpy.mockRejectedValueOnce(
        Object.assign(new Error("Unique violation"), { code: "P2002" }),
      );
      const raced = await service.getSettings("org-race-read");
      expect(raced?.organizationId).toBe("org-race-read");
    });

    it("rejects changing a system template type when another system template of that type exists", async () => {
      const tpls = await service.getTemplates("org-sys-type");
      const offerTpl = tpls.find((t) => t.type === "OFFER" && t.isSystem)!;

      await expect(
        service.updateTemplate("org-sys-type", offerTpl.id, {
          type: "REJECTION",
        }),
      ).rejects.toMatchObject({
        code: "EMAIL_TEMPLATE_SYSTEM_PROTECTED",
      });

      const updated = await service.updateTemplate(
        "org-sys-type",
        offerTpl.id,
        {
          subject: "Updated Offer Subject",
        },
      );
      expect(updated.subject).toBe("Updated Offer Subject");
    });

    it("allows localhost:1025 Mailpit in org settings only when NODE_ENV is development and rejects port changes", async () => {
      const originalEnv = env.NODE_ENV;
      const originalAllowed = env.SMTP_ALLOWED_PRIVATE_HOSTS;
      (
        env as { SMTP_ALLOWED_PRIVATE_HOSTS: string | undefined }
      ).SMTP_ALLOWED_PRIVATE_HOSTS = "";
      try {
        // Non-development environments reject loopback SMTP even on port 1025
        await expect(
          service.updateSettings("org-mailpit", {
            provider: "SMTP",
            fromName: "Recruiting",
            fromEmail: "hr@example.com",
            smtpHost: "localhost",
            smtpPort: 1025,
          }),
        ).rejects.toMatchObject({
          code: "EMAIL_SETTINGS_INVALID",
        });

        (env as { NODE_ENV: "development" | "production" | "test" }).NODE_ENV =
          "development";

        // Development accepts localhost:1025 Mailpit without failing requireDeliverySettings
        await service.updateSettings("org-mailpit", {
          provider: "SMTP",
          fromName: "Recruiting",
          fromEmail: "hr@example.com",
          smtpHost: "localhost",
          smtpPort: 1025,
          smtpUser: "",
          smtpPass: "",
        });

        const settingsService = (
          service as unknown as {
            settings: {
              requireDeliverySettings: (orgId: string) => Promise<unknown>;
            };
          }
        ).settings;
        await expect(
          settingsService.requireDeliverySettings("org-mailpit"),
        ).resolves.toMatchObject({
          smtpHost: "localhost",
          smtpPort: 1025,
        });

        // Changing port away from 1025 while keeping localhost must still be rejected
        await expect(
          service.updateSettings("org-mailpit", {
            smtpPort: 587,
          }),
        ).rejects.toMatchObject({
          code: "EMAIL_SETTINGS_INVALID",
        });
      } finally {
        (env as { NODE_ENV: "development" | "production" | "test" }).NODE_ENV =
          originalEnv;
        (
          env as { SMTP_ALLOWED_PRIVATE_HOSTS: string | undefined }
        ).SMTP_ALLOWED_PRIVATE_HOSTS = originalAllowed;
      }
    });

    it("accepts allowlisted LAN SMTP hosts (SMTP_ALLOWED_PRIVATE_HOSTS) in settings and rejects URL schemes", async () => {
      const originalEnv = env.NODE_ENV;
      const originalAllowed = env.SMTP_ALLOWED_PRIVATE_HOSTS;
      try {
        (env as { NODE_ENV: "development" | "production" | "test" }).NODE_ENV =
          "development";
        (
          env as { SMTP_ALLOWED_PRIVATE_HOSTS: string }
        ).SMTP_ALLOWED_PRIVATE_HOSTS = "10.10.31.104";

        await expect(
          service.updateSettings("org-lan-smtp", {
            provider: "SMTP",
            fromName: "Recruiting",
            fromEmail: "hr@example.com",
            smtpHost: "http://10.10.31.104",
            smtpPort: 1025,
          }),
        ).rejects.toMatchObject({
          code: "EMAIL_SETTINGS_INVALID",
        });

        await service.updateSettings("org-lan-smtp", {
          provider: "SMTP",
          fromName: "Recruiting",
          fromEmail: "hr@example.com",
          smtpHost: "10.10.31.104",
          smtpPort: 1025,
        });

        const settingsService = (
          service as unknown as {
            settings: {
              requireDeliverySettings: (orgId: string) => Promise<unknown>;
            };
          }
        ).settings;
        await expect(
          settingsService.requireDeliverySettings("org-lan-smtp"),
        ).resolves.toMatchObject({
          smtpHost: "10.10.31.104",
          smtpPort: 1025,
        });
      } finally {
        (env as { NODE_ENV: "development" | "production" | "test" }).NODE_ENV =
          originalEnv;
        (
          env as { SMTP_ALLOWED_PRIVATE_HOSTS: string }
        ).SMTP_ALLOWED_PRIVATE_HOSTS = originalAllowed;
      }
    });

    it("renders org name in header, distinguishes manual vs automated footers, includes plain text, and sanitizes OFFICE map links", async () => {
      await mockPrismaService.organization.create({
        data: {
          id: "org-branded",
          name: "Acme Studio",
          defaultLanguage: "vi",
        } as never,
      });
      await service.updateSettings("org-branded", {
        provider: "SIMULATED",
        fromName: "Acme HR",
        fromEmail: "hr@acme.example.com",
      });

      const sentPayloads: Array<{ html: string; text?: string }> = [];
      const createSpy = vi
        .spyOn(EmailTransporterFactory, "create")
        .mockImplementation(() => ({
          send: vi.fn().mockImplementation(async (p) => {
            sentPayloads.push({ html: p.html, text: p.text });
            return { success: true, status: "SENT" as const, messageId: "m-b" };
          }),
        }));

      try {
        // Manual recruiter email: header uses org name, footer omits "Automated email", plain text included, blank map link becomes plain text
        await service.executeSendEmail(
          {
            to: "cand@example.com",
            recipientName: "Candidate A",
            subject: "Interview Invitation",
            body: '<p>Location: <a href="{{interview_link}}">{{interview_link}}</a></p>',
            variables: {
              interview_link: "Floor 5, 123 Cau Giay",
              interview_link_href: "",
            },
          },
          "org-branded",
          { name: "Nguyen HR" },
        );
        expect(sentPayloads[0]?.html).toContain('<html lang="en">');
        expect(sentPayloads[0]?.html).toContain("Acme Studio");
        expect(sentPayloads[0]?.html).toContain("Message from Acme Studio");
        expect(sentPayloads[0]?.html).not.toContain("Automated email");
        expect(sentPayloads[0]?.html).toContain("© Acme Studio");
        expect(sentPayloads[0]?.html).toContain(
          "<p>Location: Floor 5, 123 Cau Giay</p>",
        );
        expect(sentPayloads[0]?.text).toContain(
          "Location: Floor 5, 123 Cau Giay",
        );

        // Automated email with valid Google Maps URL upgrades the legacy href
        await service.executeSendEmail(
          {
            to: "cand@example.com",
            recipientName: "Candidate A",
            subject: "Interview Invitation",
            body: '<p>Location: <a href="{{interview_link}}">{{interview_link}}</a></p>',
            variables: {
              interview_link: "Floor 5, 123 Cau Giay",
              interview_link_href: "https://maps.google.com/?q=Cau+Giay",
            },
            isAutomated: true,
          },
          "org-branded",
        );
        expect(sentPayloads[1]?.html).toContain(
          "Automated email from Acme Studio",
        );
        expect(sentPayloads[1]?.html).toContain(
          '<a href="https://maps.google.com/?q=Cau+Giay">Floor 5, 123 Cau Giay</a>',
        );
        expect(sentPayloads[1]?.text).toContain(
          "Floor 5, 123 Cau Giay (https://maps.google.com/?q=Cau+Giay)",
        );
      } finally {
        createSpy.mockRestore();
      }
    });

    it("seeds the 5 standard English default templates regardless of organization defaultLanguage", async () => {
      await mockPrismaService.organization.create({
        data: {
          id: "org-en-seed",
          name: "Cong Ty Viet",
          defaultLanguage: "vi",
        } as never,
      });

      const seededTemplates = await service.seedDefaultTemplates("org-en-seed");
      expect(seededTemplates).toHaveLength(5);
      const confirmTpl = seededTemplates.find(
        (t) => t.type === "APPLICATION_CONFIRMATION",
      );
      expect(confirmTpl?.subject).toContain("[Confirmation]");
      const inviteTpl = seededTemplates.find(
        (t) => t.type === "INTERVIEW_INVITATION",
      );
      expect(inviteTpl?.subject).toContain("[Interview Invitation]");
      expect(inviteTpl?.body).toContain("{{interview_link_href}}");
    });
  });
});
