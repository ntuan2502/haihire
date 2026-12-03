export interface PaginationDefaults {
  defaultPage?: number;
  defaultLimit?: number;
  maxLimit?: number;
}

export function normalizePagination(
  page?: number | string | null,
  limit?: number | string | null,
  options?: PaginationDefaults,
): { page: number; limit: number; skip: number } {
  const defaultPage = options?.defaultPage ?? 1;
  const defaultLimit = options?.defaultLimit ?? 20;
  const maxLimit = options?.maxLimit ?? 100;

  const parsedPage = Number(page ?? defaultPage);
  const safePage =
    Number.isFinite(parsedPage) && parsedPage >= 1
      ? Math.floor(parsedPage)
      : defaultPage;

  const parsedLimit = Number(limit ?? defaultLimit);
  const rawLimit =
    Number.isFinite(parsedLimit) && parsedLimit >= 1
      ? Math.floor(parsedLimit)
      : defaultLimit;
  const safeLimit = Math.min(maxLimit, Math.max(1, rawLimit));

  return {
    page: safePage,
    limit: safeLimit,
    skip: (safePage - 1) * safeLimit,
  };
}

export function calculateTotalPages(
  total: number,
  limit: number,
  minTotalPages = 0,
): number {
  const safeLimit = Math.max(1, limit);
  const pages = Math.ceil(total / safeLimit);
  return Math.max(minTotalPages, pages);
}

export function buildPaginatedResult<T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
  options?: { minTotalPages?: number },
) {
  return {
    data,
    total,
    page,
    limit,
    totalPages: calculateTotalPages(total, limit, options?.minTotalPages ?? 0),
  };
}
