import { APP_ERROR_CODES, type AppErrorCode } from "@haihire/shared";
import { AppBadRequestException, AppForbiddenException } from "./app-exception";

export function extractNormalizedObjectKey(
  urlOrPath: string,
  bucketName = process.env.MINIO_BUCKET_NAME?.trim() || "haihire-resumes",
): string {
  if (!urlOrPath) return "";
  let clean = urlOrPath.trim();
  try {
    if (clean.startsWith("http://") || clean.startsWith("https://")) {
      clean = new URL(clean).pathname;
    }
  } catch {
    // keep raw path if not a valid URL
  }
  clean = clean.replace(/\\/g, "/").replace(/^\/+/, "");
  if (clean.startsWith(`${bucketName}/`)) {
    clean = clean.slice(bucketName.length + 1);
  }
  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean);
  } catch {
    // keep raw value if malformed URI sequence
  }
  if (clean.includes("..") || decoded.includes("..")) {
    throw new AppBadRequestException(
      APP_ERROR_CODES.VALIDATION_ERROR,
      "Invalid object path: directory traversal not allowed",
    );
  }
  return clean;
}

/**
 * Ensures client-supplied resume references resolve strictly under `tenants/<orgId>/`
 * so keys under `users/`, another tenant prefix, or external URLs cannot be linked.
 */
export function assertValidTenantResumeKey(
  resumeUrl: string,
  orgId: string,
  extractObjectName?: (url: string) => string,
  errorCode: AppErrorCode = APP_ERROR_CODES.FORBIDDEN,
  message = "Cross-tenant resume reference is not permitted",
  bucketName?: string,
): void {
  if (!resumeUrl || !resumeUrl.trim()) return;
  const safeTenant = orgId.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  const normalized = extractNormalizedObjectKey(resumeUrl, bucketName);
  const resolved = extractObjectName
    ? extractObjectName(resumeUrl)
    : normalized;
  const expectedPrefix = `tenants/${safeTenant}/`;
  if (
    !safeTenant ||
    !normalized.startsWith(expectedPrefix) ||
    !resolved.startsWith(expectedPrefix)
  ) {
    throw new AppForbiddenException(errorCode, message);
  }
}

interface DocumentRefClient {
  candidate?: {
    findFirst?: (args: {
      where: {
        organizationId: string;
        resumeUrl: string;
        deletedAt?: null;
      };
      select: { id: true };
    }) => Promise<unknown>;
  };
  application?: {
    findFirst?: (args: {
      where: {
        organizationId: string;
        resumeUrl: string;
      };
      select: { id: true };
    }) => Promise<unknown>;
  };
  candidateDocument?: {
    findFirst?: (args: {
      where: {
        organizationId: string;
        url: string;
      };
      select: { id: true };
    }) => Promise<unknown>;
  };
}

/**
 * Check whether any active Candidate, Application, or CandidateDocument
 * within the same organization still references the given document URL.
 * Used before deleting the underlying MinIO object so shared CVs stay intact.
 */
export async function hasRemainingDocumentUrlReference(
  tx: unknown,
  organizationId: string,
  url: string,
  options?: { includeSoftDeletedCandidates?: boolean },
): Promise<boolean> {
  if (!tx || !organizationId || !url) return false;
  const db = tx as DocumentRefClient;

  if (typeof db.candidate?.findFirst === "function") {
    const candidateRef = await db.candidate.findFirst({
      where: {
        organizationId,
        resumeUrl: url,
        ...(options?.includeSoftDeletedCandidates ? {} : { deletedAt: null }),
      },
      select: { id: true },
    });
    if (candidateRef) return true;
  }

  if (typeof db.application?.findFirst === "function") {
    const applicationRef = await db.application.findFirst({
      where: {
        organizationId,
        resumeUrl: url,
      },
      select: { id: true },
    });
    if (applicationRef) return true;
  }

  if (typeof db.candidateDocument?.findFirst === "function") {
    const documentRef = await db.candidateDocument.findFirst({
      where: {
        organizationId,
        url,
      },
      select: { id: true },
    });
    if (documentRef) return true;
  }

  return false;
}
