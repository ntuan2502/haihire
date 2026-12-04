export const BYTES_PER_MB = 1024 * 1024;

export const MAX_RESUME_FILE_SIZE_MB = 10;
export const MAX_RESUME_FILE_SIZE_BYTES =
  MAX_RESUME_FILE_SIZE_MB * BYTES_PER_MB;
export const MAX_PDF_FILE_SIZE_BYTES = MAX_RESUME_FILE_SIZE_BYTES;
export const MAX_APPLICATION_UPLOAD_FILES = 12;

export const ALLOWED_RESUME_MIME_TYPES = [
  "application/pdf",
  "application/x-pdf",
] as const;

export const ALLOWED_RESUME_EXTENSIONS = [".pdf"] as const;

export const MAX_IMAGE_FILE_SIZE_MB = 2;
export const MAX_IMAGE_FILE_SIZE_BYTES = MAX_IMAGE_FILE_SIZE_MB * BYTES_PER_MB;
export const AVATAR_CROP_SIZE_PX = 256;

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

export const CANDIDATE_IMPORT_MAX_FILE_MB = 25;
export const CANDIDATE_IMPORT_MAX_FILE_BYTES =
  CANDIDATE_IMPORT_MAX_FILE_MB * BYTES_PER_MB;
export const CSV_DEFAULT_MAX_ROWS = 2000;
export const CSV_DEFAULT_MAX_COLUMNS = 100;
export const CANDIDATE_IMPORT_CHUNK_SIZE = 150;
export const CANDIDATE_IMPORT_CHUNK_MAX_BYTES = 64 * 1024;
export const CANDIDATE_IMPORT_TRANSPORT_MAX_CELL_LENGTH = 4000;
