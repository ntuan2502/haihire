import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  APP_ERROR_CODES,
  AUDIT_ACTIONS,
  CANDIDATE_IMPORT_CHUNK_MAX_BYTES,
  CANDIDATE_IMPORT_MAX_COLUMNS,
  Role,
  SourcingChannel,
  autoMapCsvHeaders,
  candidateImportCommitSchema,
  candidateImportPreviewSchema,
  chunkCandidateImportRows,
  escapeCsvCell,
  generateCandidateImportTemplateCsv,
  normalizeImportDate,
  normalizeImportGender,
  parseCsvText,
  splitFullNameByOrder,
} from "@haihire/shared";
import { AppNotFoundException } from "../../common/app-exception";
import type { PermissionResolverService } from "../../auth/permission-resolver.service";
import type { EventsService } from "../../events/events.service";
import type { OrganizationsAuditLogService } from "../../organizations/services/organizations-audit-log.service";
import type { PrismaService } from "../../prisma/prisma.service";
import {
  createMockPrismaService,
  createMockTable,
} from "../../test/helpers/prisma-composer-mock";
import { CandidatesImportService } from "./candidates-import.service";

describe("CSV Import Shared Helpers", () => {
  it("parses RFC-4180 CSV with UTF-8 BOM, quoted multiline values, semicolon delimiter, and detects encoding warnings", () => {
    const csv =
      '\uFEFF"First Name";"Last Name";"Email";"Notes"\r\n' +
      '"Tuấn";"Nguyễn Anh";"tuan@example.com";"Line 1\nLine ""2"""\r\n' +
      '"Mai";"Lê";"mai@example.com";"Ok"\r\n\r\n';
    const parsed = parseCsvText(csv);
    expect(parsed.delimiter).toBe(";");
    expect(parsed.hasEncodingWarning).toBe(false);
    expect(parsed.headers).toEqual([
      "First Name",
      "Last Name",
      "Email",
      "Notes",
    ]);
    expect(parsed.rows).toEqual([
      ["Tuấn", "Nguyễn Anh", "tuan@example.com", 'Line 1\nLine "2"'],
      ["Mai", "Lê", "mai@example.com", "Ok"],
    ]);

    expect(
      parseCsvText("Name,Email\nNguy\uFFFDn,a@b.com").hasEncodingWarning,
    ).toBe(true);
  });

  it("auto-maps English and Vietnamese headers without duplicate targets", () => {
    const mapping = autoMapCsvHeaders([
      "Họ và tên",
      "Email",
      "SĐT",
      "Giới tính",
      "Ngày sinh",
      "Ghi chú",
      "Unknown Column",
    ]);
    expect(mapping).toEqual({
      0: "fullName",
      1: "email",
      2: "phone",
      3: "gender",
      4: "dateOfBirth",
      5: "notes",
      6: "ignore",
    });
  });

  it("splits full names respecting LAST_FIRST vs FIRST_LAST, normalizes gender/dates, and escapes formula cells", () => {
    expect(splitFullNameByOrder("Nguyễn Anh Tuấn", "LAST_FIRST")).toEqual({
      firstName: "Tuấn",
      lastName: "Nguyễn Anh",
    });
    expect(splitFullNameByOrder("John Michael Smith", "FIRST_LAST")).toEqual({
      firstName: "John",
      lastName: "Michael Smith",
    });
    expect(normalizeImportGender("Nữ")).toBe("FEMALE");
    expect(normalizeImportDate("12/05/1998")).toEqual({
      value: "1998-05-12",
      invalid: false,
    });
    expect(normalizeImportDate("1995-02-31")).toEqual({
      value: null,
      invalid: true,
    });
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+1-415-555-0192")).toBe("'+1-415-555-0192");

    const templateCsv = generateCandidateImportTemplateCsv();
    expect(templateCsv).toContain("tuan.nguyen@example.com");
    expect(templateCsv).toContain(",+1-415-555-0192,");
    expect(parseCsvText(templateCsv).rows[1]?.[4]).toBe("+1-415-555-0192");
  });

  it("enforces row/column bounds during parsing, rejects unclosed quotes, and omits spoofable commit totals", () => {
    expect(CANDIDATE_IMPORT_MAX_COLUMNS).toBe(100);

    const tooManyCols = parseCsvText("a,b,c,d\n1,2,3,4\n", { maxColumns: 3 });
    expect(tooManyCols.exceededColumnLimit).toBe(true);
    expect(tooManyCols.rows).toEqual([]);

    const tooManyRows = parseCsvText("a,b\n1,2\n3,4\n5,6\n", { maxRows: 2 });
    expect(tooManyRows.exceededRowLimit).toBe(true);
    expect(tooManyRows.rows).toEqual([]);

    const unclosed = parseCsvText('name,email\n"Tuấn,"a@b.com"\n');
    expect(unclosed.unclosedQuoteLine).toBe(2);
    expect(unclosed.rows).toEqual([]);

    const leadingBlanksSemi = parseCsvText(
      "\r\n   \r\nEmail;First Name;Last Name\r\na@b.com;Tuấn;Nguyễn\r\n",
    );
    expect(leadingBlanksSemi.delimiter).toBe(";");
    expect(leadingBlanksSemi.headers).toEqual([
      "Email",
      "First Name",
      "Last Name",
    ]);
    expect(leadingBlanksSemi.rows).toEqual([["a@b.com", "Tuấn", "Nguyễn"]]);

    expect(() =>
      candidateImportPreviewSchema.parse({
        rows: [
          {
            rowNumber: 2,
            firstName: "A".repeat(130),
            lastName: "Nguyễn",
            email: "long@example.com",
          },
        ],
      }),
    ).not.toThrow();

    const parsedCommit = candidateImportCommitSchema.parse({
      totalSummary: {
        totalRows: 999,
        created: 999,
        updated: 0,
        skipped: 0,
        failed: 0,
        applicationsCreated: 0,
      },
      rows: [{ rowNumber: 2, firstName: "A", lastName: "B", email: "a@b.com" }],
    });
    expect("totalSummary" in parsedCommit).toBe(false);

    const longNote = "Ghi chú tiếng Việt dài ".repeat(90);
    const heavyRows = Array.from({ length: 80 }, (_, idx) => ({
      rowNumber: idx + 2,
      firstName: "Tuấn",
      lastName: "Nguyễn",
      email: `cand${idx}@example.com`,
      notes: longNote,
    }));
    const byteChunks = chunkCandidateImportRows(heavyRows);
    expect(byteChunks.length).toBeGreaterThan(1);
    const encoder = new TextEncoder();
    for (const ch of byteChunks) {
      expect(encoder.encode(JSON.stringify(ch)).length).toBeLessThanOrEqual(
        CANDIDATE_IMPORT_CHUNK_MAX_BYTES + 2,
      );
    }
  });
});

describe("CandidatesImportService", () => {
  let service: CandidatesImportService;
  let orgTable: ReturnType<typeof createMockTable>;
  let jobTable: ReturnType<typeof createMockTable>;
  let stageTable: ReturnType<typeof createMockTable>;
  let candidateTable: ReturnType<typeof createMockTable>;
  let applicationTable: ReturnType<typeof createMockTable>;
  let noteTable: ReturnType<typeof createMockTable>;
  let mockEvents: { emit: ReturnType<typeof vi.fn> };
  let mockAuditLog: { logOrg: ReturnType<typeof vi.fn> };
  let mockPermissionResolver: { resolvePermission: ReturnType<typeof vi.fn> };

  const actor = {
    id: "usr-recruiter",
    name: "Recruiter A",
    role: Role.RECRUITER,
    organizationId: "org-1",
  };

  beforeEach(() => {
    orgTable = createMockTable([
      { id: "org-1", nameDisplayOrder: "LAST_FIRST" },
    ]);
    jobTable = createMockTable([
      {
        id: "11111111-1111-4111-8111-111111111111",
        organizationId: "org-1",
        title: "Backend Engineer",
        deletedAt: null,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        organizationId: "org-2",
        title: "Other Org Job",
        deletedAt: null,
      },
    ]);
    stageTable = createMockTable([
      {
        id: "stage-applied-1",
        organizationId: "org-1",
        jobId: "11111111-1111-4111-8111-111111111111",
        category: "APPLIED",
        orderIndex: 0,
      },
    ]);
    candidateTable = createMockTable([
      {
        id: "cand-existing-1",
        organizationId: "org-1",
        firstName: "An",
        lastName: "Lê",
        displayName: null,
        email: "existing@example.com",
        phone: "0912345678",
        gender: null,
        dateOfBirth: null,
        deletedAt: null,
      },
    ]);
    applicationTable = createMockTable([]);
    noteTable = createMockTable([]);

    const mockPrisma = createMockPrismaService({
      organization: orgTable,
      job: jobTable,
      pipelineStage: stageTable,
      candidate: candidateTable,
      application: applicationTable,
      candidateNote: noteTable,
    }) as unknown as PrismaService;

    mockEvents = { emit: vi.fn() };
    mockAuditLog = { logOrg: vi.fn().mockResolvedValue(undefined) };
    mockPermissionResolver = {
      resolvePermission: vi.fn().mockResolvedValue(true),
    };

    service = new CandidatesImportService(
      mockPrisma,
      mockEvents as unknown as EventsService,
      mockAuditLog as unknown as OrganizationsAuditLogService,
      mockPermissionResolver as unknown as PermissionResolverService,
    );
  });

  it("previews candidates detecting READY, DUPLICATE_EXISTING, DUPLICATE_IN_FILE, ERROR, and phone warnings", async () => {
    const res = await service.previewImport(
      "org-1",
      {
        jobId: "11111111-1111-4111-8111-111111111111",
        rows: [
          {
            rowNumber: 2,
            firstName: "",
            lastName: "",
            fullName: "Nguyễn Anh Tuấn",
            email: "new.candidate@example.com",
            phone: "+84 912 345 678", // matches existing@example.com phone -> warning
            gender: "nam",
            dateOfBirth: "12/05/1998",
          },
          {
            rowNumber: 3,
            firstName: "An",
            lastName: "Lê",
            email: "EXISTING@example.com",
          },
          {
            rowNumber: 4,
            firstName: "An 2",
            lastName: "Lê",
            email: "new.candidate@example.com",
          },
          {
            rowNumber: 5,
            firstName: "Bad",
            lastName: "Email",
            email: "invalid-email",
          },
        ],
      },
      actor,
    );

    expect(res.summary).toEqual({
      total: 4,
      ready: 1,
      duplicateExisting: 1,
      duplicateInFile: 1,
      errors: 1,
      phoneWarnings: 1,
    });
    expect(res.rows[0]).toMatchObject({
      rowNumber: 2,
      firstName: "Tuấn",
      lastName: "Nguyễn Anh",
      phone: "+84912345678",
      gender: "MALE",
      dateOfBirth: "1998-05-12",
      status: "READY",
      phoneWarning: true,
    });
    expect(res.rows[1].status).toBe("DUPLICATE_EXISTING");
    expect(res.rows[2].status).toBe("DUPLICATE_IN_FILE");
    expect(res.rows[3]).toMatchObject({
      status: "ERROR",
      errorCode: "INVALID_EMAIL",
    });
  });

  it("commits new + existing candidates, creates notes & job applications into APPLIED stage, and emits 1 audit + SSE", async () => {
    const res = await service.commitImport(
      "org-1",
      {
        jobId: "11111111-1111-4111-8111-111111111111",
        duplicateStrategy: "SKIP",
        attachExistingToJob: true,
        isFinalBatch: true,
        rows: [
          {
            rowNumber: 2,
            firstName: "",
            lastName: "",
            fullName: "Trần Minh",
            email: "minh@example.com",
            notes: "Strong backend skills",
            sourceChannel: "linkedin",
          },
          {
            rowNumber: 3,
            firstName: "An",
            lastName: "Lê",
            email: "existing@example.com",
          },
        ],
      },
      actor,
    );

    expect(res.summary).toEqual({
      total: 2,
      created: 1,
      updated: 0,
      skipped: 1,
      failed: 0,
      applicationsCreated: 2,
    });
    expect(candidateTable.store).toHaveLength(2);
    expect(noteTable.store).toHaveLength(1);
    expect(applicationTable.store).toHaveLength(2);
    expect(applicationTable.store[0]).toMatchObject({
      stage: "APPLIED",
      stageId: "stage-applied-1",
      sourceChannel: SourcingChannel.LINKEDIN,
      sourceDetails: "CSV Import",
    });
    expect(applicationTable.store[1]).toMatchObject({
      candidateId: "cand-existing-1",
      sourceChannel: SourcingChannel.OTHER,
      sourceDetails: "CSV Import",
    });
    expect(mockEvents.emit).toHaveBeenCalledWith({
      type: "CANDIDATES_CHANGED",
      organizationId: "org-1",
    });
    expect(mockEvents.emit).toHaveBeenCalledWith({
      type: "APPLICATIONS_CHANGED",
      organizationId: "org-1",
      data: { jobId: "11111111-1111-4111-8111-111111111111" },
    });
    expect(mockAuditLog.logOrg).toHaveBeenCalledWith(
      "org-1",
      "usr-recruiter",
      AUDIT_ACTIONS.CANDIDATE_BULK_IMPORTED,
      expect.any(String),
      expect.objectContaining({
        created: 1,
        skipped: 1,
        applicationsCreated: 2,
      }),
      undefined,
      expect.any(Object),
    );
  });

  it("updates existing candidates when duplicateStrategy is UPDATE and prevents cross-tenant job or missing application:create", async () => {
    const updateRes = await service.commitImport(
      "org-1",
      {
        duplicateStrategy: "UPDATE",
        attachExistingToJob: false,
        isFinalBatch: false,
        rows: [
          {
            rowNumber: 2,
            firstName: "An Updated",
            lastName: "Lê",
            email: "existing@example.com",
            phone: "0999000111",
          },
        ],
      },
      actor,
    );

    expect(updateRes.summary.updated).toBe(1);
    expect((candidateTable.store[0] as { firstName?: string }).firstName).toBe(
      "An Updated",
    );
    expect(mockEvents.emit).toHaveBeenCalledWith({
      type: "CANDIDATES_CHANGED",
      organizationId: "org-1",
    });
    expect(mockAuditLog.logOrg).toHaveBeenCalledWith(
      "org-1",
      "usr-recruiter",
      AUDIT_ACTIONS.CANDIDATE_BULK_IMPORTED,
      expect.any(String),
      expect.objectContaining({ updated: 1, batchFinal: false }),
      undefined,
      expect.any(Object),
    );

    await expect(
      service.previewImport(
        "org-1",
        {
          jobId: "22222222-2222-4222-8222-222222222222",
          rows: [
            { rowNumber: 2, firstName: "A", lastName: "B", email: "a@b.com" },
          ],
        },
        actor,
      ),
    ).rejects.toBeInstanceOf(AppNotFoundException);

    mockPermissionResolver.resolvePermission.mockResolvedValueOnce(false);
    await expect(
      service.previewImport(
        "org-1",
        {
          jobId: "11111111-1111-4111-8111-111111111111",
          rows: [
            { rowNumber: 2, firstName: "A", lastName: "B", email: "a@b.com" },
          ],
        },
        actor,
      ),
    ).rejects.toMatchObject({
      code: APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
    });
  });

  it("enforces candidate:view on preview/commit, bounds phone matching to chunk values, and isolates FIELD_TOO_LONG rows", async () => {
    (candidateTable.store[0] as { phone?: string | null }).phone =
      "0912 345 67-8";

    const prismaWithRaw = (
      service as unknown as {
        prisma: {
          $queryRaw?: ReturnType<typeof vi.fn>;
          application: { findMany: ReturnType<typeof vi.fn> };
        };
      }
    ).prisma;
    prismaWithRaw.$queryRaw = vi.fn().mockResolvedValueOnce([
      {
        id: "cand-existing-1",
        email: "existing@example.com",
        phone: "0912 345 67-8",
      },
    ]);
    const appFindManySpy = vi.spyOn(prismaWithRaw.application, "findMany");

    const allowedPreview = await service.previewImport(
      "org-1",
      {
        jobId: "11111111-1111-4111-8111-111111111111",
        rows: [
          {
            rowNumber: 2,
            firstName: "New",
            lastName: "Candidate",
            email: "new.phone@example.com",
            phone: "0912345678",
          },
          {
            rowNumber: 3,
            firstName: "A".repeat(130),
            lastName: "Long",
            email: "long@example.com",
          },
        ],
      },
      actor,
    );
    expect(prismaWithRaw.$queryRaw).toHaveBeenCalledTimes(1);
    expect(appFindManySpy).not.toHaveBeenCalled();
    expect(allowedPreview.rows[0].phoneWarning).toBe(true);
    expect(allowedPreview.rows[1]).toMatchObject({
      status: "ERROR",
      errorCode: "FIELD_TOO_LONG",
    });
    delete prismaWithRaw.$queryRaw;

    mockPermissionResolver.resolvePermission.mockImplementation(
      async (_orgId: string, _role: string, perm: string) =>
        perm !== "candidate:view",
    );
    await expect(
      service.previewImport(
        "org-1",
        {
          rows: [
            {
              rowNumber: 2,
              firstName: "An",
              lastName: "Lê",
              email: "existing@example.com",
            },
          ],
        },
        actor,
      ),
    ).rejects.toMatchObject({
      code: APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
    });

    await expect(
      service.commitImport(
        "org-1",
        {
          duplicateStrategy: "SKIP",
          attachExistingToJob: false,
          isFinalBatch: true,
          rows: [
            {
              rowNumber: 2,
              firstName: "An",
              lastName: "Lê",
              email: "existing@example.com",
            },
          ],
        },
        actor,
      ),
    ).rejects.toMatchObject({
      code: APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
    });
  });

  it("enforces candidate:update, isolates P2002/update/application failures without aborting chunk, and keeps new rows atomic", async () => {
    mockPermissionResolver.resolvePermission.mockImplementation(
      async (_orgId: string, _role: string, perm: string) =>
        perm !== "candidate:update",
    );
    await expect(
      service.commitImport(
        "org-1",
        {
          duplicateStrategy: "UPDATE",
          attachExistingToJob: true,
          isFinalBatch: true,
          rows: [
            {
              rowNumber: 2,
              firstName: "An",
              lastName: "Lê",
              email: "existing@example.com",
            },
          ],
        },
        actor,
      ),
    ).rejects.toMatchObject({
      code: APP_ERROR_CODES.FORBIDDEN_READ_ONLY,
    });

    mockPermissionResolver.resolvePermission.mockResolvedValue(true);

    const optOutRes = await service.commitImport(
      "org-1",
      {
        jobId: "11111111-1111-4111-8111-111111111111",
        duplicateStrategy: "UPDATE",
        attachExistingToJob: false,
        isFinalBatch: true,
        rows: [
          {
            rowNumber: 2,
            firstName: "Opt Out",
            lastName: "Lê",
            email: "existing@example.com",
          },
        ],
      },
      actor,
    );
    expect(optOutRes.summary.updated).toBe(1);
    expect(optOutRes.summary.applicationsCreated).toBe(0);
    expect(applicationTable.store).toHaveLength(0);

    const prismaClient = (
      service as unknown as {
        prisma: {
          candidate: {
            updateMany: ReturnType<typeof vi.fn>;
            create: ReturnType<typeof vi.fn>;
          };
          application: { create: ReturnType<typeof vi.fn> };
        };
      }
    ).prisma;

    const origUpdateMany = prismaClient.candidate.updateMany;
    prismaClient.candidate.updateMany = vi
      .fn()
      .mockResolvedValueOnce({ count: 0 })
      .mockRejectedValueOnce(new Error("transient db failure"));
    const deletedAndFailedRes = await service.commitImport(
      "org-1",
      {
        jobId: "11111111-1111-4111-8111-111111111111",
        duplicateStrategy: "UPDATE",
        attachExistingToJob: true,
        isFinalBatch: true,
        rows: [
          {
            rowNumber: 2,
            firstName: "Gone",
            lastName: "User",
            email: "existing@example.com",
          },
          {
            rowNumber: 3,
            firstName: "Next",
            lastName: "Survivor",
            email: "next.survivor@example.com",
          },
        ],
      },
      actor,
    );
    expect(deletedAndFailedRes.summary).toMatchObject({
      updated: 0,
      skipped: 1,
      created: 1,
      applicationsCreated: 1,
    });
    expect(deletedAndFailedRes.rows[0].outcome).toBe("SKIPPED");
    expect(deletedAndFailedRes.rows[1].outcome).toBe("CREATED");

    // Failed updateMany on existing candidate records FAILED without aborting subsequent rows
    candidateTable.store.push({
      id: "cand-existing-2",
      organizationId: "org-1",
      firstName: "Two",
      lastName: "User",
      displayName: null,
      email: "existing2@example.com",
      phone: null,
      gender: null,
      dateOfBirth: null,
      deletedAt: null,
    });
    const updateRejectRes = await service.commitImport(
      "org-1",
      {
        duplicateStrategy: "UPDATE",
        attachExistingToJob: false,
        isFinalBatch: true,
        rows: [
          {
            rowNumber: 2,
            firstName: "Broken Update",
            lastName: "User",
            email: "existing2@example.com",
          },
          {
            rowNumber: 3,
            firstName: "After Fail",
            lastName: "User",
            email: "after.fail@example.com",
          },
        ],
      },
      actor,
    );
    prismaClient.candidate.updateMany = origUpdateMany;
    expect(updateRejectRes.summary).toMatchObject({
      failed: 1,
      created: 1,
    });
    expect(updateRejectRes.rows[0]).toMatchObject({
      outcome: "FAILED",
      errorCode: "CREATE_FAILED",
    });
    expect(updateRejectRes.rows[1].outcome).toBe("CREATED");

    // Isolate P2002 + non-P2002 failures across new and existing candidate attachment paths
    const origCreate = prismaClient.candidate.create;
    const invokeOrigCreate = origCreate as unknown as (
      arg: unknown,
    ) => Promise<unknown>;
    prismaClient.candidate.create = vi
      .fn()
      .mockRejectedValueOnce({ code: "P2002" })
      .mockImplementation((args: unknown) => invokeOrigCreate(args));

    const origAppCreate = prismaClient.application.create;
    prismaClient.application.create = vi
      .fn()
      .mockRejectedValueOnce(new Error("stage missing")) // existing attach fails
      .mockResolvedValueOnce({ id: "app-ok-2" }); // new row succeeds atomically

    const resilienceRes = await service.commitImport(
      "org-1",
      {
        jobId: "11111111-1111-4111-8111-111111111111",
        duplicateStrategy: "SKIP",
        attachExistingToJob: true,
        isFinalBatch: true,
        rows: [
          {
            rowNumber: 2,
            firstName: "An",
            lastName: "Lê",
            email: "existing@example.com",
          },
          {
            rowNumber: 3,
            firstName: "Race",
            lastName: "One",
            email: "race1@example.com",
          },
          {
            rowNumber: 4,
            firstName: "Survivor",
            lastName: "Two",
            email: "survivor2@example.com",
          },
        ],
      },
      actor,
    );
    prismaClient.candidate.create = origCreate;
    prismaClient.application.create = origAppCreate;

    expect(resilienceRes.summary).toMatchObject({
      failed: 1,
      skipped: 1,
      created: 1,
      applicationsCreated: 1,
    });
    expect(resilienceRes.rows[0]).toMatchObject({
      outcome: "FAILED",
      errorCode: "CREATE_FAILED",
      applicationCreated: false,
    });
    expect(resilienceRes.rows[1].outcome).toBe("SKIPPED");
    expect(resilienceRes.rows[2]).toMatchObject({
      outcome: "CREATED",
      applicationCreated: true,
    });
  });

  it("rejects import rows with invalid phone numbers (INVALID_PHONE) and canonicalizes valid phones", async () => {
    const previewRes = await service.previewImport(
      "org-1",
      {
        rows: [
          {
            rowNumber: 2,
            firstName: "Valid",
            lastName: "User",
            email: "valid.phone@example.com",
            phone: "+84 (901) 234-567",
          },
          {
            rowNumber: 3,
            firstName: "Alpha",
            lastName: "User",
            email: "alpha.phone@example.com",
            phone: "0912abc678",
          },
          {
            rowNumber: 4,
            firstName: "Short",
            lastName: "User",
            email: "short.phone@example.com",
            phone: "12345",
          },
        ],
      },
      actor,
    );

    expect(previewRes.rows[0]).toMatchObject({
      status: "READY",
      phone: "+84901234567",
      errorCode: null,
    });
    expect(previewRes.rows[1]).toMatchObject({
      status: "ERROR",
      errorCode: "INVALID_PHONE",
    });
    expect(previewRes.rows[2]).toMatchObject({
      status: "ERROR",
      errorCode: "INVALID_PHONE",
    });

    const commitRes = await service.commitImport(
      "org-1",
      {
        duplicateStrategy: "SKIP",
        attachExistingToJob: false,
        isFinalBatch: true,
        rows: [
          {
            rowNumber: 2,
            firstName: "Valid",
            lastName: "User",
            email: "valid.phone@example.com",
            phone: "+84 (901) 234-567",
          },
          {
            rowNumber: 3,
            firstName: "Alpha",
            lastName: "User",
            email: "alpha.phone@example.com",
            phone: "0912abc678",
          },
        ],
      },
      actor,
    );

    expect(commitRes.summary).toMatchObject({ created: 1, failed: 1 });
    expect(commitRes.rows[1]).toMatchObject({
      outcome: "FAILED",
      errorCode: "INVALID_PHONE",
    });
    const saved = (
      candidateTable.store as Array<{ email?: string; phone?: string | null }>
    ).find((c) => c.email === "valid.phone@example.com");
    expect(saved?.phone).toBe("+84901234567");
  });
});
