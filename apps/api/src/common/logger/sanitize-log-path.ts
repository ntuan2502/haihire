/**
 * Sanitizes request paths before writing access logs or Prometheus route labels
 * so opaque invite tokens and entity identifiers do not leak or cause high cardinality.
 */
export function sanitizeLogPath(path: string): string {
  if (!path) return "/";
  return path
    .replace(
      /(\/(?:organizations\/)?invite-links\/(?:public|join))\/[^/?#]+/gi,
      "$1/[REDACTED]",
    )
    .replace(/(\/invites\/join)\/[^/?#]+/gi, "$1/[REDACTED]")
    .replace(
      /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      "/:id",
    )
    .replace(/\/\d+(?=\/|$)/g, "/:id");
}
