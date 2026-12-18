import * as React from "react";
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, MoreHorizontal, SearchX } from "lucide-react";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { SearchInput } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const ALL = "__all__";
const cellVariant = {
  strong: "font-semibold",
  mono: "font-mono text-[13px] tracking-wide text-muted-foreground",
  muted: "text-muted-foreground",
};

/**
 * The main list view: stock, enquiries, follow-ups, services, users, dealers.
 *
 * columns: TanStack column defs. Extra options in `meta`:
 *   align: "right" (numbers) · variant: "strong" (first, identifying column) | "mono" (chassis no.) | "muted"
 *   Set enableSorting: false on the actions column.
 * filters: [{ columnId, label, options: [{ value, label }] }] — dropdowns next to the search box.
 * toolbar: extra elements at the right of the toolbar (e.g. an Export button).
 * emptyState: { icon, title, description, action } shown when there is no data at all.
 * onRowClick(row.original): makes rows open on click or Enter. rowLabel(row) names the row for screen readers.
 * initialHidden: column ids to hide while still searching and filtering on them.
 */
function DataTable({
  columns,
  data,
  loading = false,
  searchable = true,
  searchPlaceholder = "Search…",
  searchLabel = "Search the list",
  filters = [],
  toolbar,
  emptyState,
  pageSize = 10,
  getRowId,
  onRowClick,
  rowLabel,
  initialHidden = [],
  className,
}) {
  const [sorting, setSorting] = React.useState([]);
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [columnFilters, setColumnFilters] = React.useState([]);

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter, columnFilters },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnFiltersChange: setColumnFilters,
    defaultColumn: { filterFn: "equalsString" },
    globalFilterFn: "includesString",
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize },
      columnVisibility: Object.fromEntries(initialHidden.map((id) => [id, false])),
    },
  });

  const rows = table.getRowModel().rows;
  const total = table.getFilteredRowModel().rows.length;
  const { pageIndex } = table.getState().pagination;
  const from = total === 0 ? 0 : pageIndex * pageSize + 1;
  const to = Math.min(total, (pageIndex + 1) * pageSize);
  const isFiltered = Boolean(globalFilter) || columnFilters.length > 0;
  const colCount = table.getVisibleLeafColumns().length;

  const clearFilters = () => {
    setGlobalFilter("");
    setColumnFilters([]);
  };

  const handleRowActivate = (e, row) => {
    if (!onRowClick) return;
    if (e.target.closest("button, a, input, [role='menuitem'], [role='checkbox']") && e.target !== e.currentTarget) return;
    if (e.type === "keydown" && e.key !== "Enter") return;
    onRowClick(row.original);
  };

  const showToolbar = searchable || filters.length > 0 || toolbar;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {showToolbar && (
        <div className="flex flex-wrap items-center gap-2">
          {searchable && (
            <SearchInput
              aria-label={searchLabel}
              placeholder={searchPlaceholder}
              value={globalFilter}
              onChange={(e) => {
                setGlobalFilter(e.target.value);
                table.setPageIndex(0);
              }}
              wrapperClassName="max-w-xs flex-[1_1_220px]"
            />
          )}
          {filters.map((f) => {
            const column = table.getColumn(f.columnId);
            const current = column?.getFilterValue();
            return (
              <SimpleSelect
                key={f.columnId}
                aria-label={`Filter by ${f.label.toLowerCase()}`}
                className="w-auto min-w-40"
                value={current ?? ALL}
                onValueChange={(v) => {
                  column?.setFilterValue(v === ALL ? undefined : v);
                  table.setPageIndex(0);
                }}
                options={[{ value: ALL, label: `All ${f.label.toLowerCase()}` }, ...f.options]}
              />
            );
          })}
          {isFiltered && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
          {toolbar && <div className="ml-auto flex items-center gap-2">{toolbar}</div>}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table aria-busy={loading || undefined}>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => {
                  const meta = header.column.columnDef.meta || {};
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  const label = header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext());
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : canSort ? "none" : undefined}
                      className={cn(meta.align === "right" && "text-right", meta.headerClassName)}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            "-mx-1 inline-flex cursor-pointer items-center gap-1 rounded px-1 uppercase hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                            meta.align === "right" && "flex-row-reverse"
                          )}
                        >
                          {label}
                          {sorted === "asc" ? (
                            <ArrowUp aria-hidden="true" className="size-3.5" />
                          ) : sorted === "desc" ? (
                            <ArrowDown aria-hidden="true" className="size-3.5" />
                          ) : (
                            <ArrowUpDown aria-hidden="true" className="size-3.5 opacity-50" />
                          )}
                        </button>
                      ) : (
                        label
                      )}
                    </TableHead>
                  );
                })}
              </tr>
            ))}
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }, (_, i) => (
                <TableRow key={`sk-${i}`} className="hover:bg-transparent">
                  {Array.from({ length: colCount }, (_, j) => (
                    <TableCell key={j}>
                      <Skeleton className={cn("h-4", j === 0 ? "w-32" : "w-20")} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={colCount}>
                  {isFiltered || !emptyState ? (
                    <EmptyState
                      icon={SearchX}
                      title={isFiltered ? "No matches" : "Nothing here yet"}
                      description={isFiltered ? "Try a different search or clear the filters." : undefined}
                      action={isFiltered ? <Button variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button> : undefined}
                    />
                  ) : (
                    <EmptyState {...emptyState} />
                  )}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  tabIndex={onRowClick ? 0 : undefined}
                  aria-label={onRowClick && rowLabel ? rowLabel(row.original) : undefined}
                  onClick={(e) => handleRowActivate(e, row)}
                  onKeyDown={(e) => handleRowActivate(e, row)}
                  className={cn(onRowClick && "cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring")}
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta || {};
                    return (
                      <TableCell
                        key={cell.id}
                        className={cn(
                          "whitespace-nowrap",
                          cellVariant[meta.variant],
                          meta.align === "right" && "text-right tabular-nums",
                          meta.className
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {!loading && total > pageSize && (
        <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted-foreground">
          <span aria-live="polite">
            Showing <strong className="font-semibold text-foreground">{from}–{to}</strong> of{" "}
            <strong className="font-semibold text-foreground">{total}</strong>
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
              <ChevronLeft aria-hidden="true" />
              Previous
            </Button>
            <span>
              Page {pageIndex + 1} of {table.getPageCount()}
            </span>
            <Button variant="outline" size="sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
              Next
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}

/**
 * The "…" menu at the end of a row.
 * actions = [{ label, icon?, onSelect, destructive?, disabled?, separatorBefore? }]
 */
function RowActions({ label = "Actions", actions }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label}>
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {actions.map((a) => {
          const Icon = a.icon;
          return (
            <React.Fragment key={a.label}>
              {a.separatorBefore && <DropdownMenuSeparator />}
              <DropdownMenuItem destructive={a.destructive} disabled={a.disabled} onSelect={a.onSelect}>
                {Icon && <Icon aria-hidden="true" />}
                {a.label}
              </DropdownMenuItem>
            </React.Fragment>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export { DataTable, RowActions };
