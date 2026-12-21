"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUpDown } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface DataTableCardProps {
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  footerClassName?: string;
}

/**
 * Standard rounded card wrapper for data tables with an optional footer slot
 * (typically `<Pagination />`).
 */
export function DataTableCard({
  children,
  footer,
  className,
  footerClassName,
}: DataTableCardProps) {
  return (
    <div
      data-slot="data-table-card"
      className={cn(
        "rounded-xl border border-border bg-card text-card-foreground shadow-xs overflow-hidden",
        className,
      )}
    >
      {children}
      {footer && (
        <div
          className={cn(
            "py-3 px-4 sm:px-5 border-t border-border bg-muted/30",
            footerClassName,
          )}
        >
          {footer}
        </div>
      )}
    </div>
  );
}

export interface SortableTableHeadProps {
  label: string;
  isSorted: boolean;
  sortDirection: "asc" | "desc";
  onSort: () => void;
  className?: string;
}

/**
 * Sortable `<th>` header cell with Sentence case weight consistency (`font-medium`
 * unsorted, `font-semibold` active), `aria-sort` accessibility, and directional icon.
 */
export function SortableTableHead({
  label,
  isSorted,
  sortDirection,
  onSort,
  className,
}: SortableTableHeadProps) {
  const ariaSort = isSorted
    ? sortDirection === "asc"
      ? "ascending"
      : "descending"
    : "none";

  return (
    <TableHead
      aria-sort={ariaSort}
      className={cn("select-none px-4 sm:px-5", className)}
    >
      <button
        type="button"
        onClick={onSort}
        className={cn(
          "group flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded cursor-pointer",
          isSorted
            ? "font-semibold text-foreground"
            : "font-medium text-muted-foreground hover:text-foreground",
        )}
      >
        <span>{label}</span>
        {isSorted ? (
          <ArrowDown
            className={cn(
              "h-3 w-3 text-foreground transition-transform",
              sortDirection === "asc" && "rotate-180",
            )}
            aria-hidden="true"
          />
        ) : (
          <ArrowUpDown
            className="h-3 w-3 text-muted-foreground opacity-40 group-hover:opacity-100 transition-opacity"
            aria-hidden="true"
          />
        )}
      </button>
    </TableHead>
  );
}
