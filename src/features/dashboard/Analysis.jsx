import * as React from "react";
import { format, parseISO } from "date-fns";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { SimpleSelect } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Heading, Text } from "@/components/ui/typography";
import { BarList } from "@/components/charts/BarList";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { SplitBar } from "@/components/charts/SplitBar";
import { statusLabel } from "@/domain/statuses";
import {
  PERIODS, periodStart, salesPerMonth, enquiryFunnel, lostReasons, topModels, paymentSplit, afterRetail, byExecutive, stockAge, percent,
} from "@/domain/analysis";

function ChartCard({ title, description, className, children }) {
  return (
    <Card className={className}>
      <CardHeader className="flex-col items-start">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const days = (n) => count(n, "day", "days");

/** Admin only: charts on sales, enquiries, paperwork, people and stock. Counts only. */
export function Analysis({ today, enquiries, bookings, sales, vehicles, loading }) {
  const [period, setPeriod] = React.useState("1");
  const from = periodStart(today, period);
  const periodLabel = PERIODS.find((p) => p.value === period).label.toLowerCase();

  const a = React.useMemo(() => ({
    months: salesPerMonth(sales, today),
    funnel: enquiryFunnel(enquiries, from, today),
    lost: lostReasons(enquiries, from, today),
    models: topModels(sales, from, today),
    pay: paymentSplit(sales, from, today),
    paper: afterRetail(sales, from, today),
    people: byExecutive(enquiries, bookings, sales, from, today),
    age: stockAge(vehicles, today),
  }), [enquiries, bookings, sales, vehicles, from, today]);

  const f = a.funnel;
  const paperRows = ["insurance_pending", "registration_pending", "complete"].map((k) => ({
    label: statusLabel("paperwork", k),
    value: a.paper[k].count,
    note: k !== "complete" && a.paper[k].count ? `oldest ${days(a.paper[k].oldest)}` : undefined,
    to: k !== "complete" ? "/bookings?tab=paperwork" : undefined,
  }));

  return (
    <section aria-labelledby="analysis" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level={2} id="analysis">Analysis</Heading>
        <SimpleSelect aria-label="Period" className="w-auto min-w-44" value={period} onValueChange={setPeriod} options={PERIODS} />
      </div>
      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-56 w-full rounded-lg" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
          <ChartCard title="Sales per month" description="Bikes retailed in the last 6 months (bikes the customer returned are left out).">
            <ColumnChart
              label="Sales per month"
              items={a.months.map((m) => {
                const d = parseISO(`${m.month}-01`);
                return { key: m.month, label: format(d, "MMM"), value: m.value, title: `${format(d, "MMMM yyyy")}: ${m.value} sold` };
              })}
            />
          </ChartCard>

          <ChartCard title="Enquiry funnel" description={`Enquiries made ${periodLabel}, and how far they got.`}>
            <BarList
              label="Enquiry funnel"
              max={f.enquiries}
              empty="No enquiries in this period."
              items={f.enquiries ? [
                { label: "Enquiries", value: f.enquiries, note: "100%" },
                { label: "Booked", value: f.booked, note: percent(f.booked, f.enquiries) },
                { label: "Retailed", value: f.retailed, note: percent(f.retailed, f.enquiries) },
              ] : []}
            />
            {f.enquiries > 0 && (
              <Text variant="small" tone="muted" className="mt-2 px-2">
                {f.lost} lost · {f.open} still open · {percent(f.retailed, f.enquiries)} became a sale
              </Text>
            )}
          </ChartCard>

          <ChartCard title="Why enquiries were lost" description={`Enquiries closed as lost ${periodLabel}.`}>
            <BarList
              label="Why enquiries were lost"
              empty="No enquiries lost in this period."
              items={a.lost.map((r) => ({ ...r, note: percent(r.value, a.lost.reduce((s, x) => s + x.value, 0)) }))}
            />
          </ChartCard>

          <ChartCard title="After retail status" description={`Paperwork of bikes retailed ${periodLabel}.`}>
            <BarList label="After retail status" empty="No sales in this period." items={paperRows} />
          </ChartCard>

          <ChartCard title="Top models sold" description={`Bikes retailed ${periodLabel}, by model.`}>
            <BarList label="Top models sold" empty="No sales in this period." items={a.models.map((m) => ({ ...m, muted: m.other }))} />
          </ChartCard>

          <ChartCard title="Cash and finance" description={`How customers paid for bikes retailed ${periodLabel}.`}>
            <div className="flex flex-col gap-4">
              <SplitBar parts={[{ label: "Cash", value: a.pay.cash }, { label: "Finance", value: a.pay.finance }]} />
              {a.pay.financiers.length > 0 && (
                <div className="flex flex-col gap-1">
                  <Text variant="small" className="px-2 font-medium">Finance by financier</Text>
                  <BarList label="Finance by financier" items={a.pay.financiers} />
                </div>
              )}
            </div>
          </ChartCard>

          <ChartCard title="By executive" description={`Each person's work ${periodLabel}. Conversion: their enquiries from this period already retailed.`} className="lg:col-span-2">
            {a.people.length === 0 ? (
              <Text variant="small" tone="muted">No enquiries, bookings or sales in this period.</Text>
            ) : (
              <>
              <ul className="flex flex-col divide-y md:hidden">
                {a.people.map((p) => (
                  <li key={p.name} className="flex flex-col gap-0.5 py-2.5">
                    <span className="text-sm font-semibold">{p.name}</span>
                    <span className="text-[13px] text-muted-foreground tabular-nums">
                      {count(p.enquiries, "enquiry", "enquiries")} · {count(p.bookings, "booking", "bookings")} · {p.sales} retailed · {p.conversion == null ? "no conversion yet" : `${p.conversion}% conversion`}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="overflow-x-auto max-md:hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Executive</TableHead>
                      <TableHead className="text-right">Enquiries</TableHead>
                      <TableHead className="text-right">Bookings</TableHead>
                      <TableHead className="text-right">Retailed</TableHead>
                      <TableHead className="text-right">Conversion</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {a.people.map((p) => (
                      <TableRow key={p.name}>
                        <TableCell className="font-semibold">{p.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{p.enquiries}</TableCell>
                        <TableCell className="text-right tabular-nums">{p.bookings}</TableCell>
                        <TableCell className="text-right tabular-nums">{p.sales}</TableCell>
                        <TableCell className="text-right tabular-nums">{p.conversion == null ? "–" : `${p.conversion}%`}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              </>
            )}
          </ChartCard>

          <ChartCard title="Stock age" description="Bikes in the showroom now, by days since they arrived." className="lg:col-span-2">
            <BarList
              label="Stock age"
              empty="No bikes in the showroom."
              items={a.age.map((b, i) => ({ ...b, to: b.value ? "/stock?tab=showroom" : undefined, note: i === a.age.length - 1 && b.value ? "slow moving" : undefined }))}
            />
          </ChartCard>
        </div>
      )}
    </section>
  );
}
