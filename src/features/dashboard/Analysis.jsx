import { format, parseISO } from "date-fns";
import { Link } from "react-router-dom";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { SimpleSelect } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Heading, Text } from "@/components/ui/typography";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { FunnelChart } from "@/components/charts/FunnelChart";
import { DonutChart } from "@/components/charts/DonutChart";
import { StackedBars } from "@/components/charts/StackedBars";
import { Legend } from "@/components/charts/Legend";
import { PERIODS, percent } from "@/domain/analysis";
import { JOB_TYPES } from "@/domain/jobCards";
import { LOST_REASONS } from "@/features/enquiries/queries";
import { formatINR } from "@/lib/utils";

// Chart colours (src/index.css). Categories keep the same colour whatever is filtered or sorted.
const C = { blue: "var(--chart-3)", orange: "var(--chart-2)", aqua: "var(--chart-aqua)", amber: "var(--chart-amber)", grey: "var(--chart-5)" };
const REASON_COLOURS = Object.fromEntries(LOST_REASONS.map((r, i) => [r, [C.blue, C.orange, C.aqua, C.amber, C.grey][i] ?? C.grey]));
const FINANCIER_COLOURS = [C.orange, C.aqua, C.amber];
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const total = (rows) => rows.reduce((t, r) => t + r.value, 0);

function ChartCard({ title, description, className, children }) {
  return (
    <Card className={className}>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
const Big = ({ children }) => <span className="font-display text-[17px] font-bold text-foreground">{children}</span>;
const Empty = ({ children }) => <p className="py-3 text-[13px] text-muted-foreground">{children}</p>;

/** Cash, the three financiers with the most bikes, and the others together. */
function paidParts(paid) {
  const [cash, financiers] = [paid.filter((p) => p.label === "Cash"), paid.filter((p) => p.label !== "Cash")];
  const top = financiers.slice(0, financiers.length > 4 ? 3 : 4);
  const rest = total(financiers.slice(top.length));
  return [
    ...cash.map((p) => ({ ...p, color: C.blue })),
    ...top.map((p, i) => ({ ...p, color: FINANCIER_COLOURS[i] ?? C.grey })),
    ...(rest ? [{ label: "Other financiers", value: rest, color: C.grey }] : []),
  ];
}

/** Admin only: charts on sales, the workshop, enquiries, stock and paperwork. d: from useAdminDashboard(); totals only. */
export function Analysis({ d, months, onMonths }) {
  const period = months === "1" ? "this month" : `in the last ${months} months`;
  return (
    <section aria-labelledby="analysis" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level={2} id="analysis">Analysis</Heading>
        <SimpleSelect aria-label="Period" className="w-auto min-w-44" value={months} onValueChange={onMonths} options={PERIODS} />
      </div>
      {d ? <Charts d={d} period={period} /> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-56 w-full rounded-lg" />)}
        </div>
      )}
    </section>
  );
}

function Charts({ d, period }) {
  const f = d.funnel;
  const income = (d.income ?? []).map((i) => ({ ...i, name: i.type === "counter" ? "Counter sales" : JOB_TYPES[i.type] }));
  const incomeTotal = income.reduce((t, i) => t + i.parts + i.labour, 0);
  const bikes = d.brands.reduce((t, b) => t + b.inStock + b.booked, 0);
  const paid = paidParts(d.paid);
  const retailed = total(d.paid);
  const onFinance = retailed - total(d.paid.filter((p) => p.label === "Cash"));
  const lost = total(d.lost);
  const paper = [
    { label: "For insurance", value: d.paperwork.insurance, color: C.amber },
    { label: "For registration", value: d.paperwork.registration, color: C.blue },
    { label: "Complete", value: d.paperwork.complete, color: C.aqua },
  ];
  const series = [{ label: "Bikes retailed", color: C.orange }, ...(d.shop ? [{ label: "Job cards delivered", color: C.blue }] : [])];
  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <ChartCard title={d.shop ? "Sales and workshop per month" : "Sales per month"} description="The last 6 months.">
          <ColumnChart
            label="Per month"
            items={d.months.map((m, n) => {
              const day = parseISO(`${m.month}-01`);
              const now = n === d.months.length - 1;
              return {
                key: m.month, label: format(day, "MMM"), strong: now,
                values: [{ ...series[0], value: m.retailed }, ...(d.shop ? [{ ...series[1], value: m.jobs }] : [])],
                title: `${format(day, "MMMM yyyy")}: ${count(m.retailed, "bike")} retailed${d.shop ? `, ${count(m.jobs, "job card")} delivered` : ""}${now ? " so far" : ""}`,
              };
            })}
          />
          {series.length > 1 && <Legend className="mt-3" items={series} />}
        </ChartCard>

        <ChartCard title="Enquiry funnel" description={`Enquiries made ${period}, and how far they got.`}>
          {f.enquiries ? (
            <>
              <FunnelChart
                label="Enquiry funnel"
                steps={[
                  { label: "Enquiries", value: f.enquiries, share: "100%" },
                  { label: "Booked", value: f.booked, share: percent(f.booked, f.enquiries), note: "booked" },
                  { label: "Retailed", value: f.retailed, share: percent(f.retailed, f.enquiries), note: "bought" },
                ]}
              />
              <Text variant="small" tone="muted" className="mt-3">{f.lost} lost · {f.open} still open</Text>
            </>
          ) : <Empty>No enquiries in this period.</Empty>}
        </ChartCard>

        {d.shop && (
          <ChartCard title="Workshop and parts income" description={<><Big>{formatINR(incomeTotal)}</Big> {period}, by type of job.</>}>
            {income.length ? (
              <>
                <StackedBars
                  label="Workshop and parts income"
                  items={income.map((i) => ({
                    label: i.name, total: formatINR(i.parts + i.labour),
                    parts: [{ label: "Parts", value: i.parts, color: C.blue }, { label: "Labour", value: i.labour, color: C.orange }],
                    title: `${i.name}: parts ${formatINR(i.parts)}${i.type === "counter" ? ", less returns" : `, labour ${formatINR(i.labour)}`}`,
                  }))}
                />
                <Legend className="mt-3" items={[{ label: "Parts", color: C.blue }, { label: "Labour", color: C.orange }]} />
              </>
            ) : <Empty>No income in this period.</Empty>}
          </ChartCard>
        )}

        <ChartCard
          title="Stock in showroom"
          className={d.shop ? undefined : "lg:col-span-2"}
          description={<><Big>{count(bikes, "bike")}</Big> here now. Under each brand: {d.shop ? "sold and job cards" : "sold"} {period}.</>}
        >
          {d.brands.length ? (
            <>
              <StackedBars
                label="Stock in showroom"
                items={d.brands.map((b) => ({
                  label: b.brand, total: b.inStock + b.booked, to: `/stock?${new URLSearchParams({ tab: "showroom", brand: b.brand })}`,
                  parts: [{ label: "In stock", value: b.inStock, color: C.blue }, { label: "Booked", value: b.booked, color: C.amber }],
                  note: `${b.sold} sold${d.shop ? ` · ${count(b.jobs, "job card")}` : ""}`,
                  title: `${b.brand}: ${b.inStock} in stock, ${b.booked} booked`,
                }))}
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <Legend items={[{ label: "In stock", color: C.blue }, { label: "Booked", color: C.amber }]} />
                {d.over90Days > 0 && (
                  <Link to="/stock?tab=showroom" className="rounded-full bg-brand-orange/14 px-2.5 py-1 text-xs font-semibold text-brand-orange-deep hover:underline">
                    {count(d.over90Days, "bike")} here over 90 days
                  </Link>
                )}
              </div>
            </>
          ) : <Empty>No bikes in the showroom.</Empty>}
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        <ChartCard title="How customers paid" description={`Bikes retailed ${period}.`}>
          {retailed ? <DonutChart label="How customers paid" centre={percent(onFinance, retailed)} centreLabel="on finance" items={paid} /> : <Empty>No sales in this period.</Empty>}
        </ChartCard>
        <ChartCard title="Paperwork" description={`Bikes retailed ${period}.`}>
          {total(paper) ? <DonutChart label="Paperwork" centre={total(paper)} centreLabel={total(paper) === 1 ? "bike" : "bikes"} items={paper} /> : <Empty>No sales in this period.</Empty>}
        </ChartCard>
        <ChartCard title="Lost enquiries" description={`Closed as lost ${period}.`}>
          {lost ? <DonutChart label="Lost enquiries" centre={lost} centreLabel="lost" items={d.lost.map((r) => ({ ...r, color: REASON_COLOURS[r.label] ?? C.grey }))} /> : <Empty>No enquiries lost in this period.</Empty>}
        </ChartCard>
      </div>
    </>
  );
}
