# DataTable

The main way to show stock, bookings, customers and invoices.

- Header row uses the `muted` background with caption-style uppercase labels.
- The first column is the identifier (`variant: "strong"`). Chassis, engine and invoice numbers use `variant: "mono"`.
- Right-align numbers and money (`align: "right"`).
- Status goes in a Badge. Row actions go last, as outline `sm` buttons or a ghost icon menu.
- On narrow windows the table scrolls sideways inside its card. Columns never wrap into each other.

shadcn equivalent: `<Table>` (with TanStack `DataTable` for sorting and filtering).
