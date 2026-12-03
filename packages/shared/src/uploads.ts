export const MAX_RESUME_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_FILE_SIZE_BYTES = MAX_RESUME_FILE_SIZE_BYTES;

export const ALLOWED_RESUME_MIME_TYPES = [
  "application/pdf",
  "application/x-pdf",
] as const;

export const ALLOWED_RESUME_EXTENSIONS = [".pdf"] as const;

export const MAX_IMAGE_FILE_SIZE_BYTES = 2 * 1024 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export const ALLOWED_IMAGE_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
] as const;
