# DataTable

The main way to show stock, bookings, customers and invoices.

- Header row uses the `muted` background with caption-style uppercase labels.
- The first column is the identifier (`variant: "strong"`). Chassis, engine and invoice numbers use `variant: "mono"`.
- Right-align numbers and money (`align: "right"`).
- Status goes in a Badge. Row actions go last, as outline `sm` buttons or a ghost icon menu.
- On narrow windows the table scrolls sideways inside its card. Columns never wrap into each other.

shadcn equivalent: `<Table>` (with TanStack `DataTable` for sorting and filtering).

## `DataTable` component (`src/components/ui/data-table.jsx`)

```jsx
<DataTable
  columns={columns}            // TanStack column defs; meta: { variant: "strong"|"mono"|"muted", align: "right" }
  data={rows}
  filters={[{ columnId: "status", label: "Statuses", options }]}
  toolbar={<Button variant="outline">Export</Button>}
  emptyState={{ icon, title, description, action }}
  onRowClick={(row) => openSheet(row)}
  rowLabel={(row) => `${row.model}, chassis ${row.chassis}`}
/>
```

It includes:
- sorting by column heading, announced to screen readers through `aria-sort`;
- search across all columns, plus filter dropdowns;
- "Clear filters", and pages of 10 rows ("Showing 1–10 of 42");
- a loading skeleton, and separate empty states for "nothing yet" and "no matches";
- rows that open on click or Enter.

Use `RowActions` for the "…" menu in the last column, with `enableSorting: false`.
