import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from "../common/s3-client";
import type Redis from "ioredis";
import { MinioService } from "./minio.service";

describe("MinioService Security", () => {
  const service = new MinioService();

  describe("extractObjectName", () => {
    it("should extract object name from full HTTP URL", () => {
      const url =
        "http://localhost:9000/haihire-resumes/resumes/123-candidate.pdf";
      const name = service.extractObjectName(url);
      expect(name).toBe("resumes/123-candidate.pdf");
    });

    it("should extract object name from relative path with bucket name", () => {
      const path = "/haihire-resumes/resumes/my-resume.pdf";
      const name = service.extractObjectName(path);
      expect(name).toBe("resumes/my-resume.pdf");
    });

    it("should return clean path when given direct object name", () => {
      const direct = "resumes/candidate-doc.docx";
      const name = service.extractObjectName(direct);
      expect(name).toBe("resumes/candidate-doc.docx");
    });

    it("should reject path traversal attempts with '..'", () => {
      expect(() => {
        service.extractObjectName("../../etc/passwd");
      }).toThrow("directory traversal not allowed");

      expect(() => {
        service.extractObjectName("resumes/../../../secret.env");
      }).toThrow("directory traversal not allowed");
    });

    it("should handle empty or whitespace inputs gracefully", () => {
      expect(service.extractObjectName("")).toBe("");
      expect(service.extractObjectName("   ")).toBe("");
    });
  });

  describe("uploadFile Tenant Defense", () => {
    const dummyFile = {
      originalname: "resume.pdf",
      mimetype: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"),
      size: 40,
    } as Express.Multer.File;

    it("should throw AppBadRequestException when tenantOrgId is null", async () => {
      await expect(
        service.uploadFile(dummyFile, "resumes", null),
      ).rejects.toThrow("Tenant organization ID is required");
    });

    it("should throw AppBadRequestException when tenantOrgId is undefined", async () => {
      await expect(
        service.uploadFile(dummyFile, "resumes", undefined),
      ).rejects.toThrow("Tenant organization ID is required");
    });

    it("should throw AppBadRequestException when tenantOrgId is empty string", async () => {
      await expect(
        service.uploadFile(dummyFile, "resumes", "   "),
      ).rejects.toThrow("Tenant organization ID is required");
    });

    it("should sanitize traversal tenantOrgId '../../../etc/passwd' to 'etcpasswd'", async () => {
      const sendSpy = vi
        .spyOn(service["client"], "send")
        .mockResolvedValue({ ETag: "mock" } as never);
      const res = await service.uploadFile(
        dummyFile,
        "resumes",
        "../../../etc/passwd",
      );
      expect(res.fileName).toContain("tenants/etcpasswd/resumes/");
      expect(res.fileName).not.toContain("..");
      expect(sendSpy).toHaveBeenCalledTimes(1);
      expect(sendSpy.mock.calls[0]?.[0]).toBeInstanceOf(PutObjectCommand);
      sendSpy.mockRestore();
    });

    it("should preserve valid tenantOrgId 'org-abc_123'", async () => {
      const sendSpy = vi
        .spyOn(service["client"], "send")
        .mockResolvedValue({ ETag: "mock" } as never);
      const res = await service.uploadFile(dummyFile, "resumes", "org-abc_123");
      expect(res.fileName).toContain("tenants/org-abc_123/resumes/");
      sendSpy.mockRestore();
    });

    it("should throw AppBadRequestException when tenantOrgId contains only special characters '!!!@@@###'", async () => {
      await expect(
        service.uploadFile(dummyFile, "resumes", "!!!@@@###"),
      ).rejects.toThrow("Tenant organization ID is required");
    });

    it("should trim whitespace in tenantOrgId '  abc  ' to 'abc'", async () => {
      const sendSpy = vi
        .spyOn(service["client"], "send")
        .mockResolvedValue({ ETag: "mock" } as never);
      const res = await service.uploadFile(dummyFile, "resumes", "  abc  ");
      expect(res.fileName).toContain("tenants/abc/resumes/");
      sendSpy.mockRestore();
    });

    it("should reject non-pdf extensions by default and allow custom allowedExtensions for logos", async () => {
      const pngFile = {
        originalname: "logo.png",
        mimetype: "image/png",
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        size: 8,
      } as Express.Multer.File;

      await expect(
        service.uploadFile(pngFile, "logos", "org-1"),
      ).rejects.toThrow("Disallowed or missing file extension");

      const sendSpy = vi
        .spyOn(service["client"], "send")
        .mockResolvedValue({ ETag: "mock" } as never);
      const res = await service.uploadFile(
        pngFile,
        "logos",
        "org-1",
        new Set([".png", ".jpg", ".jpeg", ".webp"]),
      );
      expect(res.fileName).toMatch(/^tenants\/org-1\/logos\/.+\.png$/);
      const cmd = sendSpy.mock.calls[0]?.[0] as PutObjectCommand;
      expect(cmd.input).toMatchObject({
        Bucket: "haihire-resumes",
        Key: res.fileName,
        ContentType: "image/png",
      });
      sendSpy.mockRestore();
    });
  });

  describe("getObjectStream and getPresignedUrl Tenant Boundary (C-01)", () => {
    it("should allow getObjectStream when tenantOrgId matches prefix", async () => {
      const sendSpy = vi.spyOn(service["client"], "send").mockResolvedValue({
        Body: Readable.from([Buffer.from("ok")]),
      } as never);
      await expect(
        service.getObjectStream("tenants/org-123/resumes/doc.pdf", "org-123"),
      ).resolves.toBeInstanceOf(Readable);
      expect(sendSpy).toHaveBeenCalledTimes(1);
      const cmd = sendSpy.mock.calls[0]?.[0] as GetObjectCommand;
      expect(cmd).toBeInstanceOf(GetObjectCommand);
      expect(cmd.input).toEqual({
        Bucket: "haihire-resumes",
        Key: "tenants/org-123/resumes/doc.pdf",
      });
      sendSpy.mockRestore();
    });

    it("should throw AppForbiddenException when tenantOrgId does not match key prefix", async () => {
      await expect(
        service.getObjectStream(
          "tenants/other-org/resumes/secret.pdf",
          "org-123",
        ),
      ).rejects.toThrow(
        "Access denied: file does not belong to this organization",
      );
    });

    it("should allow getPresignedUrl when tenantOrgId matches prefix", async () => {
      const url = await service.getPresignedUrl(
        "tenants/org-abc/resumes/doc.pdf",
        3600,
        "org-abc",
      );
      expect(url).toContain("haihire-resumes/tenants/org-abc/resumes/doc.pdf");
      expect(url).toContain("X-Amz-Signature=");
      expect(url).toContain("X-Amz-Expires=3600");
    });

    it("should throw AppForbiddenException in getPresignedUrl when tenantOrgId mismatches", async () => {
      await expect(
        service.getPresignedUrl(
          "tenants/victim-org/resumes/cv.pdf",
          3600,
          "attacker-org",
        ),
      ).rejects.toThrow(
        "Access denied: file does not belong to this organization",
      );
    });

    it("should fail closed in assertTenantAccess when tenantOrgId is missing or blank", () => {
      expect(() =>
        service.assertTenantAccess("tenants/org-1/resumes/cv.pdf", undefined),
      ).toThrow("Access denied: missing organization context");
      expect(() =>
        service.assertTenantAccess("tenants/org-1/resumes/cv.pdf", "   "),
      ).toThrow("Access denied: missing organization context");
    });

    it("propagates S3 errors instead of suppressing them in test mode", async () => {
      const dummyFile = {
        originalname: "resume.pdf",
        mimetype: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n%%EOF"),
        size: 16,
      } as Express.Multer.File;

      const putSpy = vi
        .spyOn(service["client"], "send")
        .mockRejectedValueOnce(new Error("S3 write timeout"));
      await expect(
        service.uploadFile(dummyFile, "resumes", "org-1"),
      ).rejects.toThrow("S3 write timeout");
      putSpy.mockRestore();

      const delSpy = vi
        .spyOn(service["client"], "send")
        .mockRejectedValueOnce(new Error("S3 delete failed"));
      await expect(
        service.deleteFile("tenants/org-1/resumes/doc.pdf"),
      ).rejects.toThrow("S3 delete failed");
      expect(delSpy.mock.calls[0]?.[0]).toBeInstanceOf(DeleteObjectCommand);
      delSpy.mockRestore();
    });

    it("deletes all listed objects in deleteTenantPrefix and throws if S3 reports partial Errors", async () => {
      const sendSpy = vi
        .spyOn(service["client"], "send")
        .mockResolvedValueOnce({
          Contents: [
            { Key: "tenants/org-1/resumes/a.pdf" },
            { Key: "tenants/org-1/resumes/" },
            { Key: "tenants/org-1/resumes/b.pdf" },
          ],
          IsTruncated: false,
        } as never)
        .mockResolvedValueOnce({ Errors: [] } as never);

      const deleted = await service.deleteTenantPrefix("org-1");
      expect(deleted).toBe(2);
      expect(sendSpy.mock.calls[0]?.[0]).toBeInstanceOf(ListObjectsV2Command);
      const delCmd = sendSpy.mock.calls[1]?.[0] as DeleteObjectsCommand;
      expect(delCmd).toBeInstanceOf(DeleteObjectsCommand);
      expect(delCmd.input).toEqual({
        Bucket: "haihire-resumes",
        Delete: {
          Objects: [
            { Key: "tenants/org-1/resumes/a.pdf" },
            { Key: "tenants/org-1/resumes/b.pdf" },
          ],
          Quiet: true,
        },
      });
      sendSpy.mockRestore();

      const errorSpy = vi
        .spyOn(service["client"], "send")
        .mockResolvedValueOnce({
          Contents: [{ Key: "tenants/org-1/resumes/locked.pdf" }],
          IsTruncated: false,
        } as never)
        .mockResolvedValueOnce({
          Errors: [
            {
              Key: "tenants/org-1/resumes/locked.pdf",
              Code: "AccessDenied",
              Message: "Access Denied",
            },
          ],
        } as never);

      await expect(service.deleteTenantPrefix("org-1")).rejects.toThrow(
        "Failed to delete object 'tenants/org-1/resumes/locked.pdf'",
      );
      errorSpy.mockRestore();
    });
  });

  describe("getTenantUsageBytes & storage usage cache", () => {
    const dummyPdf = {
      originalname: "cv.pdf",
      mimetype: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
      size: 512,
    } as Express.Multer.File;

    it("aggregates multi-page ListObjectsV2 sizes skipping folder markers and caches in Redis with 60s TTL", async () => {
      const mockRedis = {
        get: vi.fn().mockResolvedValue(null),
        set: vi.fn().mockResolvedValue("OK"),
        del: vi.fn().mockResolvedValue(1),
        eval: vi.fn().mockResolvedValue(1),
      };
      const cachedService = new MinioService(mockRedis as unknown as Redis);
      const sendSpy = vi
        .spyOn(cachedService["client"], "send")
        .mockResolvedValueOnce({
          Contents: [
            { Key: "tenants/org-9/resumes/", Size: 0 },
            { Key: "tenants/org-9/resumes/a.pdf", Size: 1024 },
          ],
          IsTruncated: true,
          NextContinuationToken: "page-2",
        } as never)
        .mockResolvedValueOnce({
          Contents: [
            { Key: "tenants/org-9/logos/logo.png", Size: 2048 },
            { Key: "tenants/org-9/resumes/empty.pdf" },
          ],
          IsTruncated: false,
        } as never);

      const total = await cachedService.getTenantUsageBytes("org-9");

      expect(total).toBe(3072);
      expect(sendSpy).toHaveBeenCalledTimes(2);
      expect(mockRedis.set).toHaveBeenCalledWith(
        "haihire:org_storage_bytes:org-9",
        "3072",
        "EX",
        60,
      );
      sendSpy.mockRestore();
    });

    it("returns cached byte count without calling S3 on Redis hit", async () => {
      const mockRedis = {
        get: vi.fn().mockResolvedValue("4096"),
        set: vi.fn(),
        del: vi.fn(),
        eval: vi.fn(),
      };
      const cachedService = new MinioService(mockRedis as unknown as Redis);
      const sendSpy = vi.spyOn(cachedService["client"], "send");

      const total = await cachedService.getTenantUsageBytes("org-9");

      expect(total).toBe(4096);
      expect(sendSpy).not.toHaveBeenCalled();
      sendSpy.mockRestore();
    });

    it("increments cached usage conditionally on uploadFile and invalidates on deleteFile and deleteTenantPrefix", async () => {
      const mockRedis = {
        get: vi.fn(),
        set: vi.fn(),
        del: vi.fn().mockResolvedValue(1),
        eval: vi.fn().mockResolvedValue(4608),
      };
      const cachedService = new MinioService(mockRedis as unknown as Redis);
      const sendSpy = vi
        .spyOn(cachedService["client"], "send")
        .mockResolvedValueOnce({ ETag: "mock" } as never)
        .mockResolvedValueOnce({} as never)
        .mockResolvedValueOnce({
          Contents: [{ Key: "tenants/org-9/resumes/a.pdf", Size: 512 }],
          IsTruncated: false,
        } as never)
        .mockResolvedValueOnce({ Errors: [] } as never);

      await cachedService.uploadFile(dummyPdf, "resumes", "org-9");
      expect(mockRedis.eval).toHaveBeenCalledWith(
        expect.stringContaining("INCRBY"),
        1,
        "haihire:org_storage_bytes:org-9",
        "512",
      );

      await cachedService.deleteFile("tenants/org-9/resumes/a.pdf");
      expect(mockRedis.del).toHaveBeenCalledWith(
        "haihire:org_storage_bytes:org-9",
      );

      mockRedis.del.mockClear();
      await cachedService.deleteTenantPrefix("org-9");
      expect(mockRedis.del).toHaveBeenCalledWith(
        "haihire:org_storage_bytes:org-9",
      );
      sendSpy.mockRestore();
    });
  });
});
