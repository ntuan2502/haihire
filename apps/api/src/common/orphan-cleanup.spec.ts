import { describe, it, expect, vi, beforeEach } from "vitest";
import { Logger } from "@nestjs/common";
import { cleanupOrphans, extractObjectNameFromUrl } from "./orphan-cleanup";
import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  type S3Client,
} from "./s3-client";

describe("orphan-cleanup", () => {
  describe("extractObjectNameFromUrl", () => {
    it("extracts object key from full http URL", () => {
      const url =
        "http://localhost:9000/haihire-resumes/tenants/org-1/resumes/doc1.pdf";
      expect(extractObjectNameFromUrl(url, "haihire-resumes")).toBe(
        "tenants/org-1/resumes/doc1.pdf",
      );
    });

    it("extracts object key from relative path with leading slash", () => {
      const path = "/haihire-resumes/tenants/org-2/resumes/doc2.pdf";
      expect(extractObjectNameFromUrl(path, "haihire-resumes")).toBe(
        "tenants/org-2/resumes/doc2.pdf",
      );
    });

    it("returns empty string when url is empty or whitespace", () => {
      expect(extractObjectNameFromUrl("")).toBe("");
      expect(extractObjectNameFromUrl("   ")).toBe("");
    });
  });

  describe("cleanupOrphans safety and execution", () => {
    let mockS3Client: {
      send: ReturnType<typeof vi.fn>;
    };

    const mockS3Objects = (
      items: Array<{ name: string; size?: number; lastModified?: Date }>,
      deleteBehavior?: (bucket: string, key: string) => Promise<void>,
    ) => {
      mockS3Client.send.mockImplementation(async (command: unknown) => {
        if (command instanceof ListObjectsV2Command) {
          return {
            Contents: items.map((item) => ({
              Key: item.name,
              Size: item.size,
              LastModified: item.lastModified,
            })),
            IsTruncated: false,
          };
        }
        if (command instanceof DeleteObjectCommand) {
          if (deleteBehavior) {
            await deleteBehavior(
              command.input.Bucket ?? "",
              command.input.Key ?? "",
            );
          }
          return {};
        }
        throw new Error("Unexpected S3 command in test");
      });
    };

    const getDeleteCalls = () =>
      mockS3Client.send.mock.calls
        .map((call) => call[0])
        .filter(
          (cmd): cmd is DeleteObjectCommand =>
            cmd instanceof DeleteObjectCommand,
        );

    beforeEach(() => {
      vi.clearAllMocks();
      mockS3Client = {
        send: vi.fn(),
      };
    });

    it("aborts and throws immediately if CandidateDocument query fails (F01 safety lock)", async () => {
      // Arrange
      const mockDb = {
        candidateDocument: {
          findMany: vi.fn().mockRejectedValue(new Error("PostgreSQL timeout")),
        },
      };

      // Act & Assert
      await expect(
        cleanupOrphans({
          dbClient: mockDb,
          minioClient: mockS3Client as unknown as S3Client,
        }),
      ).rejects.toThrow(
        /MinIO Orphan Cleanup aborted: Failed to query CandidateDocument references: PostgreSQL timeout/,
      );

      // Verify no S3 list or delete occurred
      expect(mockS3Client.send).not.toHaveBeenCalled();
    });

    it("aborts and throws immediately if Application query fails (F01 safety lock)", async () => {
      // Arrange
      const mockDb = {
        candidateDocument: {
          findMany: vi.fn().mockResolvedValue([]),
        },
        application: {
          findMany: vi
            .fn()
            .mockRejectedValue(new Error("Connection reset by peer")),
        },
      };

      // Act & Assert
      await expect(
        cleanupOrphans({
          dbClient: mockDb,
          minioClient: mockS3Client as unknown as S3Client,
        }),
      ).rejects.toThrow(
        /MinIO Orphan Cleanup aborted: Failed to query Application references: Connection reset by peer/,
      );

      expect(mockS3Client.send).not.toHaveBeenCalled();
    });

    it("aborts and throws immediately if Candidate query fails (F01 safety lock)", async () => {
      // Arrange
      const mockDb = {
        candidateDocument: {
          findMany: vi.fn().mockResolvedValue([]),
        },
        application: {
          findMany: vi.fn().mockResolvedValue([]),
        },
        candidate: {
          findMany: vi.fn().mockRejectedValue(new Error("Deadlock detected")),
        },
      };

      // Act & Assert
      await expect(
        cleanupOrphans({
          dbClient: mockDb,
          minioClient: mockS3Client as unknown as S3Client,
        }),
      ).rejects.toThrow(
        /MinIO Orphan Cleanup aborted: Failed to query Candidate references: Deadlock detected/,
      );

      expect(mockS3Client.send).not.toHaveBeenCalled();
    });

    it("successfully deletes orphans older than threshold and preserves referenced or grace period files", async () => {
      // Arrange
      const now = new Date();
      const fortyDaysAgo = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000);
      const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);

      const mockDb = {
        candidateDocument: {
          findMany: vi
            .fn()
            .mockResolvedValue([
              { url: "tenants/org-1/resumes/active-ref.pdf" },
            ]),
        },
        application: {
          findMany: vi.fn().mockResolvedValue([]),
        },
        candidate: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      };

      const items = [
        {
          name: "tenants/org-1/resumes/active-ref.pdf",
          size: 1024,
          lastModified: fortyDaysAgo,
        },
        {
          name: "tenants/org-1/resumes/recent-orphan.pdf",
          size: 2048,
          lastModified: fiveDaysAgo,
        },
        {
          name: "tenants/org-1/resumes/old-orphan.pdf",
          size: 4096,
          lastModified: fortyDaysAgo,
        },
      ];

      mockS3Objects(items);

      // Act
      const report = await cleanupOrphans({
        dryRun: false,
        thresholdDays: 30,
        dbClient: mockDb,
        minioClient: mockS3Client as unknown as S3Client,
      });

      // Assert
      expect(report.scannedCount).toBe(3);
      expect(report.dbRefCount).toBe(1);
      expect(report.orphanCount).toBe(2);
      expect(report.preservedGraceCount).toBe(1);
      expect(report.deletedCount).toBe(1);
      expect(report.bytesFreed).toBe(4096);
      expect(report.deletedFiles).toEqual([
        "tenants/org-1/resumes/old-orphan.pdf",
      ]);
      expect(report.preservedFiles).toEqual([
        "tenants/org-1/resumes/recent-orphan.pdf",
      ]);

      const deleteCalls = getDeleteCalls();
      expect(deleteCalls).toHaveLength(1);
      expect(deleteCalls[0]?.input).toEqual({
        Bucket: "haihire-resumes",
        Key: "tenants/org-1/resumes/old-orphan.pdf",
      });
    });

    it("does not delete files when dryRun is true", async () => {
      // Arrange
      const now = new Date();
      const fortyDaysAgo = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000);

      const mockDb = {
        candidateDocument: { findMany: vi.fn().mockResolvedValue([]) },
        application: { findMany: vi.fn().mockResolvedValue([]) },
        candidate: { findMany: vi.fn().mockResolvedValue([]) },
      };

      const items = [
        {
          name: "tenants/org-1/resumes/old-orphan.pdf",
          size: 4096,
          lastModified: fortyDaysAgo,
        },
      ];

      mockS3Objects(items);

      // Act
      const report = await cleanupOrphans({
        dryRun: true,
        thresholdDays: 30,
        dbClient: mockDb,
        minioClient: mockS3Client as unknown as S3Client,
      });

      // Assert
      expect(report.deletedCount).toBe(1);
      expect(getDeleteCalls()).toHaveLength(0);
    });

    it("preserves active organization logos referenced via logoObjectKey while removing stale replaced logos", async () => {
      const now = new Date();
      const fortyDaysAgo = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000);

      const mockDb = {
        candidateDocument: { findMany: vi.fn().mockResolvedValue([]) },
        application: { findMany: vi.fn().mockResolvedValue([]) },
        candidate: { findMany: vi.fn().mockResolvedValue([]) },
        organization: {
          findMany: vi
            .fn()
            .mockResolvedValue([
              { logoObjectKey: "tenants/org-1/logos/current-logo.png" },
            ]),
        },
      };

      const items = [
        {
          name: "tenants/org-1/logos/current-logo.png",
          size: 5120,
          lastModified: fortyDaysAgo,
        },
        {
          name: "tenants/org-1/logos/replaced-old-logo.png",
          size: 2048,
          lastModified: fortyDaysAgo,
        },
      ];

      mockS3Objects(items);

      const report = await cleanupOrphans({
        dryRun: false,
        thresholdDays: 30,
        dbClient: mockDb,
        minioClient: mockS3Client as unknown as S3Client,
      });

      expect(report.deletedFiles).toEqual([
        "tenants/org-1/logos/replaced-old-logo.png",
      ]);
      const deleteCalls = getDeleteCalls();
      expect(deleteCalls).toHaveLength(1);
      expect(deleteCalls[0]?.input).toEqual({
        Bucket: "haihire-resumes",
        Key: "tenants/org-1/logos/replaced-old-logo.png",
      });
    });

    it("preserves active user avatars referenced via avatarObjectKey while removing stale replaced avatars", async () => {
      const now = new Date();
      const fortyDaysAgo = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000);

      const mockDb = {
        candidateDocument: { findMany: vi.fn().mockResolvedValue([]) },
        application: { findMany: vi.fn().mockResolvedValue([]) },
        candidate: { findMany: vi.fn().mockResolvedValue([]) },
        organization: { findMany: vi.fn().mockResolvedValue([]) },
        user: {
          findMany: vi
            .fn()
            .mockResolvedValue([
              { avatarObjectKey: "users/usr-1/avatars/current-avatar.webp" },
            ]),
        },
      };

      const items = [
        {
          name: "users/usr-1/avatars/current-avatar.webp",
          size: 3072,
          lastModified: fortyDaysAgo,
        },
        {
          name: "users/usr-1/avatars/stale-avatar.webp",
          size: 2048,
          lastModified: fortyDaysAgo,
        },
      ];

      mockS3Objects(items);

      const report = await cleanupOrphans({
        dryRun: false,
        thresholdDays: 30,
        dbClient: mockDb,
        minioClient: mockS3Client as unknown as S3Client,
      });

      expect(report.deletedFiles).toEqual([
        "users/usr-1/avatars/stale-avatar.webp",
      ]);
      const deleteCalls = getDeleteCalls();
      expect(deleteCalls).toHaveLength(1);
      expect(deleteCalls[0]?.input).toEqual({
        Bucket: "haihire-resumes",
        Key: "users/usr-1/avatars/stale-avatar.webp",
      });
    });

    it("wraps reference queries inside withSystemRlsBypass when provided on dbClient", async () => {
      const txDb = {
        candidateDocument: { findMany: vi.fn().mockResolvedValue([]) },
        application: { findMany: vi.fn().mockResolvedValue([]) },
        candidate: { findMany: vi.fn().mockResolvedValue([]) },
        organization: { findMany: vi.fn().mockResolvedValue([]) },
      };
      const withSystemRlsBypass = vi.fn(
        async (fn: (tx: typeof txDb) => Promise<unknown>) => fn(txDb),
      );
      mockS3Objects([]);

      await cleanupOrphans({
        dryRun: true,
        dbClient: { withSystemRlsBypass } as never,
        minioClient: mockS3Client as unknown as S3Client,
      });

      expect(withSystemRlsBypass).toHaveBeenCalledTimes(1);
      expect(txDb.candidateDocument.findMany).toHaveBeenCalledTimes(1);
    });

    it("logs via Nest Logger and continues deleting remaining orphans when DeleteObjectCommand fails once", async () => {
      const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
      const mockDb = {
        candidateDocument: { findMany: vi.fn().mockResolvedValue([]) },
        application: { findMany: vi.fn().mockResolvedValue([]) },
        candidate: { findMany: vi.fn().mockResolvedValue([]) },
        organization: { findMany: vi.fn().mockResolvedValue([]) },
      };

      const items = [
        {
          name: "tenants/org-1/resumes/fail.pdf",
          size: 1024,
          lastModified: fortyDaysAgo,
        },
        {
          name: "tenants/org-1/resumes/ok.pdf",
          size: 2048,
          lastModified: fortyDaysAgo,
        },
      ];

      mockS3Objects(items, async (_bucket, key) => {
        if (key.endsWith("fail.pdf")) {
          throw new Error("S3 busy");
        }
      });

      const loggerErrorSpy = vi
        .spyOn(Logger.prototype, "error")
        .mockImplementation(() => {});

      const report = await cleanupOrphans({
        dryRun: false,
        thresholdDays: 30,
        dbClient: mockDb,
        minioClient: mockS3Client as unknown as S3Client,
      });

      expect(loggerErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          "Failed to remove orphan object tenants/org-1/resumes/fail.pdf: S3 busy",
        ),
      );
      expect(report.deletedFiles).toEqual(["tenants/org-1/resumes/ok.pdf"]);
      expect(report.deletedCount).toBe(1);
      loggerErrorSpy.mockRestore();
    });

    it("paginates ListObjectsV2Command across ContinuationToken pages", async () => {
      const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
      const mockDb = {
        candidateDocument: { findMany: vi.fn().mockResolvedValue([]) },
        application: { findMany: vi.fn().mockResolvedValue([]) },
        candidate: { findMany: vi.fn().mockResolvedValue([]) },
        organization: { findMany: vi.fn().mockResolvedValue([]) },
      };

      mockS3Client.send.mockImplementation(async (command: unknown) => {
        if (command instanceof ListObjectsV2Command) {
          if (!command.input.ContinuationToken) {
            return {
              Contents: [
                {
                  Key: "tenants/org-1/resumes/page1.pdf",
                  Size: 100,
                  LastModified: fortyDaysAgo,
                },
              ],
              IsTruncated: true,
              NextContinuationToken: "token-page-2",
            };
          }
          return {
            Contents: [
              {
                Key: "users/user-2/avatars/page2.png",
                Size: 200,
                LastModified: fortyDaysAgo,
              },
            ],
            IsTruncated: false,
          };
        }
        return {};
      });

      const report = await cleanupOrphans({
        dryRun: true,
        thresholdDays: 30,
        dbClient: mockDb,
        minioClient: mockS3Client as unknown as S3Client,
      });

      expect(report.scannedCount).toBe(2);
      expect(report.deletedFiles).toEqual([
        "tenants/org-1/resumes/page1.pdf",
        "users/user-2/avatars/page2.png",
      ]);
      expect(report.bytesFreed).toBe(300);
    });

    it("aborts immediately before scanning or deleting when thresholdDays is NaN, negative, or fractional (C-04)", async () => {
      const mockDb = {
        candidateDocument: { findMany: vi.fn().mockResolvedValue([]) },
        application: { findMany: vi.fn().mockResolvedValue([]) },
        candidate: { findMany: vi.fn().mockResolvedValue([]) },
        organization: { findMany: vi.fn().mockResolvedValue([]) },
      };

      for (const invalidThreshold of [Number.NaN, -1, 1.5, Infinity]) {
        await expect(
          cleanupOrphans({
            dryRun: false,
            thresholdDays: invalidThreshold,
            dbClient: mockDb,
            minioClient: mockS3Client as unknown as S3Client,
          }),
        ).rejects.toThrow(/thresholdDays must be a non-negative integer/);
      }

      expect(mockS3Client.send).not.toHaveBeenCalled();
      expect(mockDb.candidateDocument.findMany).not.toHaveBeenCalled();
    });
  });
});
