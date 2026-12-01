import { describe, expect, it, vi } from "vitest";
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
      const putSpy = vi
        .spyOn(service["client"], "putObject")
        .mockResolvedValue({ etag: "mock", versionId: null });
      const res = await service.uploadFile(
        dummyFile,
        "resumes",
        "../../../etc/passwd",
      );
      expect(res.fileName).toContain("tenants/etcpasswd/resumes/");
      expect(res.fileName).not.toContain("..");
      putSpy.mockRestore();
    });

    it("should preserve valid tenantOrgId 'org-abc_123'", async () => {
      const putSpy = vi
        .spyOn(service["client"], "putObject")
        .mockResolvedValue({ etag: "mock", versionId: null });
      const res = await service.uploadFile(dummyFile, "resumes", "org-abc_123");
      expect(res.fileName).toContain("tenants/org-abc_123/resumes/");
      putSpy.mockRestore();
    });

    it("should throw AppBadRequestException when tenantOrgId contains only special characters '!!!@@@###'", async () => {
      await expect(
        service.uploadFile(dummyFile, "resumes", "!!!@@@###"),
      ).rejects.toThrow("Tenant organization ID is required");
    });

    it("should trim whitespace in tenantOrgId '  abc  ' to 'abc'", async () => {
      const putSpy = vi
        .spyOn(service["client"], "putObject")
        .mockResolvedValue({ etag: "mock", versionId: null });
      const res = await service.uploadFile(dummyFile, "resumes", "  abc  ");
      expect(res.fileName).toContain("tenants/abc/resumes/");
      putSpy.mockRestore();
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

      const putSpy = vi
        .spyOn(service["client"], "putObject")
        .mockResolvedValue({ etag: "mock", versionId: null });
      const res = await service.uploadFile(
        pngFile,
        "logos",
        "org-1",
        new Set([".png", ".jpg", ".jpeg", ".webp"]),
      );
      expect(res.fileName).toMatch(/^tenants\/org-1\/logos\/.+\.png$/);
      putSpy.mockRestore();
    });
  });

  describe("getObjectStream and getPresignedUrl Tenant Boundary (C-01)", () => {
    it("should allow getObjectStream when tenantOrgId matches prefix", async () => {
      const getSpy = vi
        .spyOn(service["client"], "getObject")
        .mockResolvedValue({} as never);
      await expect(
        service.getObjectStream("tenants/org-123/resumes/doc.pdf", "org-123"),
      ).resolves.toBeDefined();
      expect(getSpy).toHaveBeenCalledWith(
        "haihire-resumes",
        "tenants/org-123/resumes/doc.pdf",
      );
      getSpy.mockRestore();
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
      const presignedSpy = vi
        .spyOn(service["client"], "presignedGetObject")
        .mockResolvedValue("https://minio.test/presigned");
      const url = await service.getPresignedUrl(
        "tenants/org-abc/resumes/doc.pdf",
        3600,
        "org-abc",
      );
      expect(url).toBe("https://minio.test/presigned");
      presignedSpy.mockRestore();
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

    it("propagates MinIO errors instead of suppressing them in test mode", async () => {
      const dummyFile = {
        originalname: "resume.pdf",
        mimetype: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n%%EOF"),
        size: 16,
      } as Express.Multer.File;

      const putSpy = vi
        .spyOn(service["client"], "putObject")
        .mockRejectedValueOnce(new Error("MinIO write timeout"));
      await expect(
        service.uploadFile(dummyFile, "resumes", "org-1"),
      ).rejects.toThrow("MinIO write timeout");
      putSpy.mockRestore();

      const delSpy = vi
        .spyOn(service["client"], "removeObject")
        .mockRejectedValueOnce(new Error("MinIO delete failed"));
      await expect(
        service.deleteFile("tenants/org-1/resumes/doc.pdf"),
      ).rejects.toThrow("MinIO delete failed");
      delSpy.mockRestore();
    });
  });
});
