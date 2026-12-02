import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
  TableHead,
} from "@/components/ui/table";
import { DataTableCard, SortableTableHead } from "./data-table";

describe("Shared Table Primitives & DataTable Helpers", () => {
  it("renders Table primitives with Sentence case font-medium heads and DataTableCard footer", () => {
    render(
      <DataTableCard footer={<div data-testid="table-footer">Pager</div>}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Candidate</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Alice</TableCell>
              <TableCell className="text-right">View</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </DataTableCard>,
    );

    expect(screen.getByTestId("table-footer")).toBeTruthy();

    const headerEl = screen.getByRole("columnheader", { name: "Candidate" });
    expect(headerEl.getAttribute("scope")).toBe("col");
    expect(headerEl.className).toContain("font-medium");
    expect(headerEl.className).not.toContain("uppercase");

    const thead = headerEl.closest("thead");
    expect(thead?.className).toContain("font-medium");
    expect(thead?.className).not.toContain("uppercase");

    expect(screen.getByText("Alice")).toBeTruthy();
  });

  it("renders SortableTableHead with aria-sort states and fires onSort", () => {
    const onSort = vi.fn();

    const { rerender } = render(
      <Table>
        <TableHeader>
          <TableRow>
            <SortableTableHead
              label="Email"
              isSorted={false}
              sortDirection="desc"
              onSort={onSort}
            />
          </TableRow>
        </TableHeader>
      </Table>,
    );

    const col = screen.getByRole("columnheader", { name: "Email" });
    expect(col.getAttribute("aria-sort")).toBe("none");

    const btn = screen.getByRole("button", { name: "Email" });
    expect(btn.className).toContain("font-medium");
    fireEvent.click(btn);
    expect(onSort).toHaveBeenCalledTimes(1);

    rerender(
      <Table>
        <TableHeader>
          <TableRow>
            <SortableTableHead
              label="Email"
              isSorted={true}
              sortDirection="asc"
              onSort={onSort}
            />
          </TableRow>
        </TableHeader>
      </Table>,
    );

    expect(
      screen
        .getByRole("columnheader", { name: "Email" })
        .getAttribute("aria-sort"),
    ).toBe("ascending");
    expect(screen.getByRole("button", { name: "Email" }).className).toContain(
      "font-semibold",
    );

    rerender(
      <Table>
        <TableHeader>
          <TableRow>
            <SortableTableHead
              label="Email"
              isSorted={true}
              sortDirection="desc"
              onSort={onSort}
            />
          </TableRow>
        </TableHeader>
      </Table>,
    );

    expect(
      screen
        .getByRole("columnheader", { name: "Email" })
        .getAttribute("aria-sort"),
    ).toBe("descending");
  });
});
