import * as React from "react";
import { Hash, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Text } from "@/components/ui/typography";
import { formatDate } from "@/lib/dates";

const columns = (Noun) => [
  { accessorKey: "firstNo", header: "Missing no.", meta: { variant: "strong", sortKind: "number" }, cell: ({ row: { original: g } }) => (g.missing === 1 ? g.firstNo : `${g.firstNo} to ${g.lastNo}`) },
  { accessorKey: "missing", header: "How many", meta: { align: "right" } },
  { accessorKey: "afterOn", header: `${Noun} before`, meta: { variant: "muted", sortKind: "date" }, cell: ({ row: { original: g } }) => `No. ${g.firstNo - 1}, ${formatDate(g.afterOn)}` },
  { accessorKey: "beforeOn", header: `${Noun} after`, meta: { variant: "muted", sortKind: "date" }, cell: ({ row: { original: g } }) => `No. ${g.lastNo + 1}, ${formatDate(g.beforeOn)}` },
];

/** Gaps in the numbers typed from a paper book. `noun`: "receipt" or "bill". `query`: their useQuery result. */
export function MissingNumbers({ noun, gaps, query }) {
  const cols = React.useMemo(() => columns(noun === "bill" ? "Bill" : "Receipt"), [noun]);
  if (query.isError) {
    return (
      <Card className="p-4">
        <EmptyState
          title="Couldn't load the missing numbers" description={query.error.message}
          action={<Button variant="outline" onClick={() => query.refetch()} loading={query.isFetching}><RefreshCw aria-hidden="true" />Try again</Button>}
        />
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <Text variant="small" tone="muted">{noun === "bill" ? "Bill" : "Receipt"} numbers nobody has typed in, between the first and the last one entered. Check them with your team.</Text>
      <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
        <DataTable
          columns={cols} data={gaps} loading={query.isLoading} getRowId={(g) => String(g.firstNo)} searchable={false} pageSize={20}
          emptyState={{ icon: Hash, title: "No missing numbers", description: `Every ${noun} number so far has been entered.` }}
        />
      </Card>
    </div>
  );
}
