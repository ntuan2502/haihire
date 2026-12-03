export const ORG_SLUG_MIN_LENGTH = 2;
export const ORG_SLUG_MAX_LENGTH = 60;
export const ORG_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Generates a URL-friendly ASCII slug with Vietnamese diacritic folding
 * (e.g., "Công ty Đổi mới" -> "cong-ty-doi-moi").
 */
export function slugify(input?: string | null): string {
  if (!input) return "";
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Sanitizes live user input for an organization slug while preserving
 * intermediate hyphens as the user types.
 */
export function sanitizeOrganizationSlugInput(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9-]/g, "");
}

/**
 * Builds the canonical SEO-friendly job slug matching the backend resolver
 * (`{title-slug}-{shortId}` or `job.id` when title yields an empty slug).
 */
export function buildCareerJobSlug(job: {
  id: string;
  title?: string | null;
}): string {
  const baseSlug = job.title ? slugify(job.title) : "";
  return baseSlug ? `${baseSlug}-${job.id.slice(0, 8)}` : job.id;
}

/**
 * Builds the public career portal URL path for an organization's job posting.
 */
export function buildCareerJobPath(
  orgSlug: string,
  job: { id: string; title?: string | null },
): string {
  return `/careers/${orgSlug}/${buildCareerJobSlug(job)}`;
}
