import { fixUtf8String } from "@haihire/shared";

export { fixUtf8String };

const EXTENSION_MIME_MAP: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

/**
 * Resolves a reliable document MIME type from explicit metadata or filename/URL extension.
 */
export function resolveDocumentMimeType(
  explicitMimeType?: string | null,
  fileNameOrUrl?: string | null,
): string | null {
  const normalizedExplicit = explicitMimeType?.split(";")[0]?.trim();
  if (normalizedExplicit && normalizedExplicit !== "application/octet-stream") {
    return normalizedExplicit;
  }

  if (fileNameOrUrl) {
    const cleanPath = fileNameOrUrl.split(/[?#]/)[0]?.toLowerCase() || "";
    for (const [ext, mime] of Object.entries(EXTENSION_MIME_MAP)) {
      if (cleanPath.endsWith(ext)) {
        return mime;
      }
    }
  }

  return normalizedExplicit || null;
}
