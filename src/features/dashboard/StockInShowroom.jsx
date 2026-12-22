import * as React from "react";
import { Link } from "react-router-dom";
import { ChevronRight, ChevronDown, Bike } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/typography";
import { stockByBrand } from "@/domain/analysis";
import { SplitBar } from "@/components/charts/SplitBar";
import { Legend } from "@/components/charts/Legend";

const IN_STOCK = "var(--chart-3)";
const BOOKED = "var(--chart-amber)";
const split = (r) => [{ label: "In stock", value: r.inStock, color: IN_STOCK }, { label: "Booked", value: r.booked, color: BOOKED }];

const stockLink = (params) => `/stock?${new URLSearchParams({ tab: "showroom", ...params })}`;

/** Bikes in the showroom (In stock and Booked) by brand; each brand opens to its models. */
export function StockInShowroom({ vehicles, loading }) {
  const brands = React.useMemo(() => stockByBrand(vehicles), [vehicles]);
  const [open, setOpen] = React.useState(() => new Set());
  const toggle = (b) => setOpen((s) => { const n = new Set(s); n.has(b) ? n.delete(b) : n.add(b); return n; });
  const sum = (k) => brands.reduce((t, b) => t + b[k], 0);

  return (
    <Card>
      <CardHeader className="flex-col items-start">
        <CardTitle>Stock in showroom</CardTitle>
        <CardDescription>Bikes here now, by brand. Open a brand to see its models.</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto max-md:px-2">
        {loading ? (
          <Skeleton className="h-24 w-full" />
        ) : brands.length === 0 ? (
          <Text variant="small" tone="muted" className="flex items-center gap-2"><Bike aria-hidden="true" className="size-4" />No bikes in the showroom.</Text>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="max-md:px-2"><span className="md:hidden">Brand</span><span className="max-md:hidden">Brand and model</span></TableHead>
                <TableHead className="max-md:hidden">Split</TableHead>
                <TableHead className="text-right max-md:px-2">In stock</TableHead>
                <TableHead className="text-right max-md:px-2">Booked</TableHead>
                <TableHead className="text-right max-md:px-2">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {brands.map((b) => {
                const isOpen = open.has(b.brand);
                return (
                  <React.Fragment key={b.brand}>
                    <TableRow>
                      <TableCell className="py-0 max-md:px-2">
                        <button
                          type="button"
                          onClick={() => toggle(b.brand)}
                          aria-expanded={isOpen}
                          className="-ml-2 flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md px-2 font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          {isOpen ? <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" /> : <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />}
                          {b.brand}
                          <span className="sr-only">{isOpen ? ", hide models" : ", show models"}</span>
                        </button>
                      </TableCell>
                      <TableCell className="max-md:hidden"><SplitBar parts={split(b)} height="h-2" className="w-32" /></TableCell>
                      <TableCell className="max-md:px-2 text-right tabular-nums">{b.inStock}</TableCell>
                      <TableCell className="max-md:px-2 text-right tabular-nums">{b.booked}</TableCell>
                      <TableCell className="max-md:px-2 text-right font-semibold tabular-nums">{b.total}</TableCell>
                    </TableRow>
                    {isOpen && b.models.map((m) => (
                      <TableRow key={m.model} className="bg-muted/40">
                        <TableCell className="py-0 pl-9 max-md:pr-2 max-md:pl-7">
                          <Link
                            to={stockLink({ model: `${b.brand} ${m.model}` })}
                            className="flex min-h-10 items-center text-brand-orange-deep underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                          >
                            {m.model}
                          </Link>
                        </TableCell>
                        <TableCell className="max-md:hidden" />
                        <TableCell className="max-md:px-2 text-right tabular-nums">{m.inStock}</TableCell>
                        <TableCell className="max-md:px-2 text-right tabular-nums">{m.booked}</TableCell>
                        <TableCell className="max-md:px-2 text-right tabular-nums">{m.total}</TableCell>
                      </TableRow>
                    ))}
                    {isOpen && (
                      <TableRow className="bg-muted/40">
                        <TableCell colSpan={5} className="py-0 pl-9 max-md:pl-7">
                          <Link
                            to={stockLink({ brand: b.brand })}
                            className="flex min-h-10 items-center gap-1 text-[13px] font-medium text-brand-orange-deep underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                          >
                            See all {b.brand} bikes in stock
                            <ChevronRight aria-hidden="true" className="size-3.5" />
                          </Link>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                );
              })}
              <TableRow className="border-t-2">
                <TableCell className="font-semibold max-md:px-2">All brands</TableCell>
                <TableCell className="max-md:hidden"><Legend className="text-xs" items={[{ label: "In stock", color: IN_STOCK }, { label: "Booked", color: BOOKED }]} /></TableCell>
                <TableCell className="max-md:px-2 text-right font-semibold tabular-nums">{sum("inStock")}</TableCell>
                <TableCell className="max-md:px-2 text-right font-semibold tabular-nums">{sum("booked")}</TableCell>
                <TableCell className="max-md:px-2 text-right font-semibold tabular-nums">{sum("total")}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
