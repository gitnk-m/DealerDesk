import * as React from "react";
import { Copy } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Heading, Mono, Text } from "@/components/ui/typography";
import { toast } from "@/components/ui/toaster";
import { useAuth } from "@/app/auth";
import { formatQty, reorderText } from "@/domain/parts";
import { usePartners } from "@/features/partners/queries";
import { useLastVendors } from "./queries";

const NO_VENDOR = "No vendor yet";

/** Low-stock parts grouped by the vendor who last supplied them, to copy into WhatsApp. */
export function ReorderDialog({ open, onOpenChange, parts }) {
  const { dealer } = useAuth();
  const { data: last = [], isLoading, isError, error } = useLastVendors(open);
  const { data: vendors = [] } = usePartners("vendors");
  const groups = React.useMemo(() => {
    const nameOf = Object.fromEntries(vendors.map((v) => [v.id, v.name]));
    const vendorOf = Object.fromEntries(last.map((l) => [l.partId, nameOf[l.vendorId]]));
    const by = {};
    for (const p of parts) (by[vendorOf[p.id] ?? NO_VENDOR] ??= []).push(p);
    return Object.entries(by)
      .sort(([a], [b]) => (a === NO_VENDOR) - (b === NO_VENDOR) || a.localeCompare(b))
      .map(([vendorName, list]) => ({ vendorName, parts: list }));
  }, [parts, last, vendors]);

  async function copy(list, what) {
    try {
      await navigator.clipboard.writeText(reorderText(list, dealer.name));
      toast.success(`${what} copied. Paste it into WhatsApp.`);
    } catch {
      toast.error("Couldn't copy. Select the list and copy it by hand.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reorder list</DialogTitle>
          <DialogDescription>Parts at or below their reorder level, by the vendor who last supplied them.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-5">
          {isLoading && <Skeleton className="h-32 w-full" />}
          {isError && <Text variant="small" tone="danger">{error.message}</Text>}
          {!isLoading && !isError && groups.map((g) => (
            <section key={g.vendorName} aria-label={g.vendorName} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <Heading level={3}>{g.vendorName}</Heading>
                {groups.length > 1 && (
                  <Button variant="ghost" onClick={() => copy([g], "This vendor's list")} aria-label={`Copy the list for ${g.vendorName}`}><Copy aria-hidden="true" />Copy</Button>
                )}
              </div>
              <ul className="rounded-md border">
                {g.parts.map((p) => (
                  <li key={p.id} className="flex items-baseline justify-between gap-3 border-b px-3 py-2 text-sm last:border-b-0">
                    <span className="min-w-0">{p.name} <Mono className="text-xs text-muted-foreground">{p.partNo}</Mono></span>
                    <span className="whitespace-nowrap text-muted-foreground">{formatQty(p.stock, p.unit)} left</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="ghost">Close</Button></DialogClose>
          <Button onClick={() => copy(groups, "Reorder list")} disabled={isLoading || isError || !groups.length}><Copy aria-hidden="true" />Copy list</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
