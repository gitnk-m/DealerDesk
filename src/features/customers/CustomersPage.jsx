import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { RefreshCw, Users } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Heading, Text } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { useLastDefined } from "@/lib/use-last-defined";
import { useCustomers, useEnquiries } from "@/features/enquiries/queries";
import { NewEnquiryDialog } from "@/features/enquiries/NewEnquiryDialog";
import { EnquiryPanel } from "@/features/enquiries/EnquiryPanel";
import { useRetails } from "@/features/retail/queries";
import { SalePanel } from "@/features/retail/SalePanel";
import { CustomerSheet } from "./CustomerSheet";
import { EditCustomerDialog } from "./EditCustomerDialog";
import { formatMobile } from "@/lib/utils";

export default function CustomersPage() {
  const { profile, access } = useAuth();
  const isAdmin = profile.role === "admin";
  const { data: rows = [], isLoading, isError, error, refetch, isFetching } = useCustomers();
  const { data: enquiries = [] } = useEnquiries();
  // ?open=<id> (e.g. from the activity log) opens that record on arrival
  const [params] = useSearchParams();
  const [openId, setOpenId] = React.useState(() => params.get("open"));
  const [action, setAction] = React.useState(null); // "edit" | "enquiry"
  const [enquiryId, setEnquiryId] = React.useState(null);
  const [saleId, setSaleId] = React.useState(null);
  const { data: sales = [] } = useRetails();

  const current = rows.find((c) => c.id === openId);
  const shown = useLastDefined(current);
  const canWrite = access === "full" && (isAdmin || shown?.ownerId === profile.id);

  const enquiriesOf = React.useMemo(() => {
    const map = {};
    for (const e of enquiries) (map[e.customerId] ??= []).push(e);
    return map;
  }, [enquiries]);

  const columns = React.useMemo(
    () => [
      { accessorKey: "name", header: "Name", meta: { variant: "strong" } },
      { accessorKey: "mobile", header: "Mobile", meta: { variant: "muted" }, cell: ({ getValue }) => formatMobile(getValue()) },
      { accessorKey: "address", header: "Address", meta: { variant: "muted", className: "max-w-56 truncate" } },
      ...(isAdmin ? [{ accessorKey: "ownerName", header: "Executive", meta: { variant: "muted" } }] : []),
      { accessorKey: "openEnquiries", header: "Open enquiries", meta: { align: "right" } },
    ],
    [isAdmin]
  );
  // counts go into the rows themselves, so the table refreshes when enquiries arrive
  const tableRows = React.useMemo(
    () => rows.map((c) => ({ ...c, openEnquiries: (enquiriesOf[c.id] ?? []).filter((e) => e.status === "open").length })),
    [rows, enquiriesOf]
  );

  const ownerOptions = [...new Set(rows.map((c) => c.ownerName))].sort().map((n) => ({ value: n, label: n }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Heading level={1}>Customers</Heading>
        <Text tone="muted" className="mt-1">
          {isAdmin ? "Every customer in your dealership." : "Your customers."} New customers are added with New enquiry.
        </Text>
      </div>

      <Card className="p-4 max-md:border-0 max-md:bg-transparent max-md:p-0">
        {isError ? (
          <EmptyState
            title="Couldn't load the customers"
            description={error.message}
            action={<Button variant="outline" onClick={() => refetch()} loading={isFetching}><RefreshCw aria-hidden="true" />Try again</Button>}
          />
        ) : (
          <DataTable
            columns={columns}
            data={tableRows}
            loading={isLoading}
            getRowId={(c) => c.id}
            searchPlaceholder="Name, mobile or address…"
            searchLabel="Search customers"
            filters={isAdmin ? [{ columnId: "ownerName", label: "Executives", options: ownerOptions }] : []}
            pageSize={20}
            onRowClick={(c) => setOpenId(c.id)}
            rowLabel={(c) => `${c.name}, ${formatMobile(c.mobile)}`}
            emptyState={{ icon: Users, title: "No customers yet", description: "Customers are added from Enquiries, with New enquiry." }}
          />
        )}
      </Card>

      <CustomerSheet
        open={Boolean(current) && !action && !enquiryId && !saleId}
        onOpenChange={(o) => !o && setOpenId(null)}
        customer={shown}
        enquiries={shown ? enquiriesOf[shown.id] ?? [] : []}
        canWrite={canWrite}
        showOwner={isAdmin}
        onEdit={() => setAction("edit")}
        onNewEnquiry={() => setAction("enquiry")}
        onOpenEnquiry={setEnquiryId}
        sales={shown ? sales.filter((r) => r.customerId === shown.id) : []}
        onOpenSale={setSaleId}
      />
      <EditCustomerDialog open={action === "edit"} onOpenChange={(o) => !o && setAction(null)} customer={shown} />
      <NewEnquiryDialog
        open={action === "enquiry"}
        onOpenChange={(o) => !o && setAction(null)}
        customer={shown}
        onCreated={(id) => setEnquiryId(id)}
      />
      <EnquiryPanel enquiryId={enquiryId} onClose={() => setEnquiryId(null)} enquiries={enquiries} />
      <SalePanel saleId={saleId} onClose={() => setSaleId(null)} sales={sales} />
    </div>
  );
}
