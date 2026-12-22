import * as React from "react";
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, MoreHorizontal, SearchX, SlidersHorizontal } from "lucide-react";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { SearchInput } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useIsPhone } from "@/lib/use-media-query";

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
 * initialFilters: [{ id: columnId, value }] applied when the table first shows (e.g. from a link).
 *
 * On phones (under 768px) each row shows as a card, with no sideways scrolling:
 *   the first column is the card's title, a column with id "status" becomes the badge at its top right,
 *   a column with id "actions" its "…" menu, and every other column a labelled line.
 *   meta.mobile: "title" | "badge" | "menu" | "hide" overrides that; meta.mobileLabel renames a line.
 *   meta.sortKind: "date" | "number" | "text" words the Sort choices (guessed from the column id otherwise).
 *   Filters move behind a Filters button, sorting into a Sort dropdown, and pages into Show more.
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
  initialFilters = [],
  className,
}) {
  const [sorting, setSorting] = React.useState([]);
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [columnFilters, setColumnFilters] = React.useState(initialFilters);
  const isPhone = useIsPhone();
  const [limit, setLimit] = React.useState(pageSize);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  React.useEffect(() => setLimit(pageSize), [pageSize, globalFilter, columnFilters, sorting]);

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

  if (isPhone) {
    return (
      <PhoneList
        table={table}
        loading={loading}
        searchable={searchable}
        searchLabel={searchLabel}
        searchPlaceholder={searchPlaceholder}
        globalFilter={globalFilter}
        setGlobalFilter={setGlobalFilter}
        filters={filters}
        filtersOpen={filtersOpen}
        setFiltersOpen={setFiltersOpen}
        columnFilters={columnFilters}
        sorting={sorting}
        setSorting={setSorting}
        toolbar={toolbar}
        isFiltered={isFiltered}
        clearFilters={clearFilters}
        emptyState={emptyState}
        onRowClick={onRowClick}
        rowLabel={rowLabel}
        limit={limit}
        setLimit={setLimit}
        pageSize={pageSize}
        className={className}
      />
    );
  }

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

// ---------------------------------------------------------------------------
// Phone layout: one card per row
// ---------------------------------------------------------------------------

const headerText = (column) => {
  const meta = column.columnDef.meta || {};
  if (meta.mobileLabel) return meta.mobileLabel;
  return typeof column.columnDef.header === "string" ? column.columnDef.header : "";
};

/** What a column becomes on a card: title, badge, menu, hide, or a labelled line. */
function cardRole(column, index) {
  const meta = column.columnDef.meta || {};
  if (meta.mobile) return meta.mobile;
  if (column.id === "actions") return "menu";
  if (column.id === "status") return "badge";
  if (index === 0) return "title";
  return "line";
}

function sortKind(column) {
  const meta = column.columnDef.meta || {};
  if (meta.sortKind) return meta.sortKind;
  if (/(On|Date|At)$/.test(column.id)) return "date";
  if (meta.align === "right") return "number";
  return "text";
}

const SORT_WORDS = {
  date: ["oldest first", "newest first"],
  number: ["lowest first", "highest first"],
  text: ["A to Z", "Z to A"],
};
const DEFAULT_SORT = "__default__";

function PhoneList({
  table, loading, searchable, searchLabel, searchPlaceholder, globalFilter, setGlobalFilter, filters, filtersOpen, setFiltersOpen,
  columnFilters, sorting, setSorting, toolbar, isFiltered, clearFilters, emptyState, onRowClick, rowLabel, limit, setLimit, pageSize, className,
}) {
  const all = table.getPrePaginationRowModel().rows;
  const shown = all.slice(0, limit);
  const columns = table.getVisibleLeafColumns();

  const sortOptions = [
    { value: DEFAULT_SORT, label: "Default order" },
    ...columns
      .filter((c) => c.getCanSort() && headerText(c) && ["title", "line"].includes(cardRole(c, columns.indexOf(c))))
      .flatMap((c) => {
        const [up, down] = SORT_WORDS[sortKind(c)];
        return [
          { value: `${c.id}:asc`, label: `${headerText(c)}, ${up}` },
          { value: `${c.id}:desc`, label: `${headerText(c)}, ${down}` },
        ];
      }),
  ];
  const sortValue = sorting[0] ? `${sorting[0].id}:${sorting[0].desc ? "desc" : "asc"}` : DEFAULT_SORT;

  const activeFilters = columnFilters.length;


  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {searchable && (
        <SearchInput
          aria-label={searchLabel}
          placeholder={searchPlaceholder}
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          wrapperClassName="w-full"
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {filters.length > 0 && (
          <Button variant="outline" size="sm" className="h-10" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog">
            <SlidersHorizontal aria-hidden="true" />
            Filters{activeFilters ? ` · ${activeFilters}` : ""}
          </Button>
        )}
        {sortOptions.length > 1 && (
          <SimpleSelect
            aria-label="Sort"
            className="h-10 min-w-0 flex-1"
            value={sortValue}
            onValueChange={(v) => {
              if (v === DEFAULT_SORT) return setSorting([]);
              const [id, dir] = v.split(":");
              setSorting([{ id, desc: dir === "desc" }]);
            }}
            options={sortOptions}
          />
        )}
        {toolbar && <div className="flex items-center gap-2">{toolbar}</div>}
      </div>
      {isFiltered && (
        <div className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
          <span aria-live="polite">{all.length} {all.length === 1 ? "match" : "matches"}</span>
          <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>
        </div>
      )}

      {loading ? (
        <ul className="flex flex-col gap-2" aria-busy="true">
          {Array.from({ length: 3 }, (_, i) => (
            <li key={i} className="flex flex-col gap-2 rounded-lg border bg-card p-4">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-56" />
              <Skeleton className="h-3 w-32" />
            </li>
          ))}
        </ul>
      ) : all.length === 0 ? (
        <div className="rounded-lg border bg-card">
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
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((row) => {
            const cells = row.getVisibleCells();
            const part = (role) => cells.filter((c) => cardRole(c.column, columns.indexOf(c.column)) === role);
            const render = (c) => flexRender(c.column.columnDef.cell, c.getContext());
            const [title] = part("title");
            const badges = part("badge");
            const menus = part("menu");
            // a line with nothing in it (no mobile number, no address) is left off the card
            const lines = part("line").filter((c) => {
              const v = c.getValue();
              return !(v == null || (typeof v === "string" && !v.trim()));
            });
            return (
              <li key={row.id}>
                {/* The title is the card's button; it stretches over the whole card, so a tap anywhere opens the row.
                    The "…" menu sits above it as its own button. */}
                <div
                  className={cn(
                    "relative flex flex-col gap-2 rounded-lg border bg-card p-4 text-sm",
                    onRowClick && "cursor-pointer transition-colors hover:bg-accent active:bg-accent has-[[data-card-open]:focus-visible]:outline-2 has-[[data-card-open]:focus-visible]:outline-ring"
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1 font-semibold break-words [&_*]:whitespace-normal">
                      {onRowClick ? (
                        <button
                          type="button"
                          data-card-open=""
                          onClick={() => onRowClick(row.original)}
                          aria-label={rowLabel ? rowLabel(row.original) : undefined}
                          className="w-full cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-lg"
                        >
                          {title && render(title)}
                        </button>
                      ) : (
                        title && render(title)
                      )}
                    </div>
                    {badges.map((c) => <div key={c.id} className="shrink-0">{render(c)}</div>)}
                    {menus.map((c) => <div key={c.id} className="relative z-10 -mt-1 -mr-2 shrink-0">{render(c)}</div>)}
                  </div>
                  {lines.length > 0 && (
                    <dl className="flex flex-col gap-1">
                      {lines.map((c) => {
                        const meta = c.column.columnDef.meta || {};
                        const label = headerText(c.column);
                        return (
                          <div key={c.id} className="flex gap-3 text-[13px]">
                            {label && <dt className="w-24 shrink-0 text-muted-foreground">{label}</dt>}
                            <dd className={cn("min-w-0 flex-1 break-words [&_*]:whitespace-normal", cellVariant[meta.variant], meta.variant === "muted" && "text-foreground")}>
                              {render(c)}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && all.length > shown.length && (
        <div className="flex flex-col items-center gap-2 pt-1">
          <span className="text-[13px] text-muted-foreground" aria-live="polite">
            Showing {shown.length} of {all.length}
          </span>
          <Button variant="outline" className="w-full" onClick={() => setLimit((n) => n + pageSize)}>
            Show {Math.min(pageSize, all.length - shown.length)} more
          </Button>
        </div>
      )}

      {filters.length > 0 && (
        <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
          <DialogContent size="sm">
            <DialogHeader>
              <DialogTitle>Filters</DialogTitle>
              <DialogDescription>Show only the rows you need.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              {filters.map((f) => {
                const column = table.getColumn(f.columnId);
                const current = column?.getFilterValue();
                const id = `phone-filter-${f.columnId}`;
                return (
                  <div key={f.columnId} className="flex flex-col gap-1.5">
                    <label htmlFor={id} className="text-[13px] font-medium">{f.label}</label>
                    <SimpleSelect
                      id={id}
                      className="w-full"
                      value={current ?? ALL}
                      onValueChange={(v) => column?.setFilterValue(v === ALL ? undefined : v)}
                      options={[{ value: ALL, label: `All ${f.label.toLowerCase()}` }, ...f.options]}
                    />
                  </div>
                );
              })}
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => columnFilters.length && table.resetColumnFilters()} disabled={!activeFilters}>
                Clear filters
              </Button>
              <DialogClose asChild>
                <Button variant="navy">Show {all.length} {all.length === 1 ? "result" : "results"}</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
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
        <Button variant="ghost" size="icon-sm" className="max-md:size-10" aria-label={label}>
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
