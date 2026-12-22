import * as React from "react";
import { format, parseISO } from "date-fns";
import { Link } from "react-router-dom";
import { Check, Clock } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { SimpleSelect } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Heading, Text } from "@/components/ui/typography";
import { BarList } from "@/components/charts/BarList";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { FunnelChart } from "@/components/charts/FunnelChart";
import { DonutChart } from "@/components/charts/DonutChart";
import { GaugeChart } from "@/components/charts/GaugeChart";
import { SplitBar } from "@/components/charts/SplitBar";
import { Legend } from "@/components/charts/Legend";
import {
  PERIODS, periodStart, salesPerMonth, enquiryFunnel, lostReasons, topModels, paymentSplit, afterRetail, byExecutive, stockAge, percent,
} from "@/domain/analysis";
import { LOST_REASONS } from "@/features/enquiries/queries";

// Chart colours (src/index.css). Categories keep the same colour whatever is filtered or sorted.
const C = { blue: "var(--chart-3)", orange: "var(--chart-2)", aqua: "var(--chart-aqua)", amber: "var(--chart-amber)", grey: "var(--chart-5)" };
const REASON_COLOURS = Object.fromEntries(LOST_REASONS.map((r, i) => [r, [C.blue, C.orange, C.aqua, C.amber, C.grey][i] ?? C.grey]));
const PERSON_COLOURS = [C.blue, C.aqua, C.amber, C.orange, C.grey];
const AGE_COLOURS = ["var(--chart-orange-1)", "var(--chart-orange-2)", "var(--chart-orange-3)", "var(--chart-orange-4)"];
const tint = (colour, pct = 16) => `color-mix(in oklab, ${colour} ${pct}%, transparent)`;

function ChartCard({ title, description, aside, className, children }) {
  return (
    <Card className={className}>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {aside}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const initials = (name) => name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const Empty = ({ children }) => <p className="py-3 text-[13px] text-muted-foreground">{children}</p>;

/** Paperwork after retail: a split bar and one tile per state. */
function AfterRetail({ paper }) {
  const states = [
    { key: "insurance_pending", label: "Insurance pending", colour: C.amber, icon: Clock },
    { key: "registration_pending", label: "Registration pending", colour: C.blue, icon: Clock },
    { key: "complete", label: "Complete", colour: C.aqua, icon: Check },
  ];
  const total = states.reduce((s, x) => s + paper[x.key].count, 0);
  if (!total) return <Empty>No sales in this period.</Empty>;
  return (
    <div className="flex flex-col gap-3">
      <SplitBar parts={states.map((x) => ({ label: x.label, value: paper[x.key].count, color: x.colour }))} />
      <div className="grid grid-cols-3 gap-2">
        {states.map(({ key, label, colour, icon: Icon }) => {
          const p = paper[key];
          const tile = (
            <>
              <span className="flex items-start gap-1.5 text-xs font-semibold text-foreground">
                <Icon aria-hidden="true" className="mt-px size-3.5 shrink-0" style={{ color: colour }} />
                {label}
              </span>
              <span className="font-display text-2xl leading-8 font-bold tabular-nums">{p.count}</span>
              <span className="text-xs text-muted-foreground">
                {key === "complete" ? `${percent(p.count, total)} of sales` : p.count ? `oldest ${count(p.oldest, "day", "days")}` : "none waiting"}
              </span>
            </>
          );
          const cls = "flex flex-col gap-0.5 rounded-lg p-2.5 sm:p-3";
          return key === "complete" ? (
            <div key={key} className={cls} style={{ background: tint(colour) }}>{tile}</div>
          ) : (
            <Link key={key} to="/bookings?tab=paperwork" className={`${cls} hover:ring-2 hover:ring-border focus-visible:outline-2 focus-visible:outline-ring`} style={{ background: tint(colour) }}>
              {tile}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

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
  const lostTotal = a.lost.reduce((s, r) => s + r.value, 0);
  const average = f.enquiries ? Math.round((f.retailed / f.enquiries) * 100) : null;
  const topSales = Math.max(1, ...a.people.map((p) => p.sales));
  const personColour = Object.fromEntries([...a.people].map((p) => p.name).sort().map((n, i) => [n, PERSON_COLOURS[i % PERSON_COLOURS.length]]));
  const slow = a.age[a.age.length - 1].value;
  const thisMonth = today.slice(0, 7);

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
          <ChartCard title="Sales per month" description="Bikes retailed in the last 6 months.">
            <ColumnChart
              label="Sales per month"
              items={a.months.map((m) => {
                const d = parseISO(`${m.month}-01`);
                const now = m.month === thisMonth;
                return {
                  key: m.month, label: format(d, "MMM"), value: m.value, strong: now,
                  color: now ? C.orange : C.blue,
                  title: `${format(d, "MMMM yyyy")}: ${m.value} sold${now ? " so far" : ""}`,
                };
              })}
            />
            <Legend className="mt-3" items={[{ label: "Earlier months", color: C.blue }, { label: "This month so far", color: C.orange }]} />
          </ChartCard>

          <ChartCard title="Enquiry funnel" description={`Enquiries made ${periodLabel}, and how far they got.`}>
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

          <ChartCard title="Why enquiries were lost" description={`Enquiries closed as lost ${periodLabel}.`}>
            {lostTotal ? (
              <DonutChart
                label="Why enquiries were lost"
                centre={lostTotal}
                centreLabel="lost"
                items={a.lost.map((r) => ({ ...r, color: REASON_COLOURS[r.label] ?? C.grey }))}
              />
            ) : <Empty>No enquiries lost in this period.</Empty>}
          </ChartCard>

          <ChartCard title="After retail status" description={`Paperwork of bikes retailed ${periodLabel}.`}>
            <AfterRetail paper={a.paper} />
          </ChartCard>

          <ChartCard title="Top models sold" description={`Bikes retailed ${periodLabel}, by model.`}>
            <BarList ranked label="Top models sold" empty="No sales in this period." items={a.models.map((m) => ({ ...m, muted: m.other }))} />
          </ChartCard>

          <ChartCard title="Cash and finance" description={`How customers paid for bikes retailed ${periodLabel}.`}>
            {a.pay.cash + a.pay.finance ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-5">
                  <GaugeChart
                    label="Cash and finance"
                    caption="on finance"
                    parts={[{ label: "Cash", value: a.pay.cash, color: C.blue }, { label: "Finance", value: a.pay.finance, color: C.orange }]}
                  />
                  <Legend
                    className="flex-col text-sm"
                    items={[
                      { label: "Cash", color: C.blue, value: a.pay.cash, note: percent(a.pay.cash, a.pay.cash + a.pay.finance) },
                      { label: "Finance", color: C.orange, value: a.pay.finance, note: percent(a.pay.finance, a.pay.cash + a.pay.finance) },
                    ]}
                  />
                </div>
                {a.pay.financiers.length > 0 && (
                  <ul className="flex flex-wrap gap-2" aria-label="Finance by financier">
                    {a.pay.financiers.map((x) => (
                      <li key={x.label} className="rounded-full border px-3 py-1 text-[13px]">
                        {x.label} <span className="ml-1 font-semibold tabular-nums">{x.value}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : <Empty>No sales in this period.</Empty>}
          </ChartCard>

          <ChartCard
            title="By executive"
            description={`Each person's work ${periodLabel}. Conversion: their enquiries from this period already retailed${average ? `; green is at or above the dealership's ${average}%` : ""}.`}
            className="lg:col-span-2"
          >
            {a.people.length === 0 ? (
              <Empty>No enquiries, bookings or sales in this period.</Empty>
            ) : (
              <>
                <ul className="flex flex-col divide-y md:hidden">
                  {a.people.map((p) => (
                    <li key={p.name} className="flex items-center gap-3 py-2.5">
                      <Avatar name={p.name} colour={personColour[p.name]} />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-sm font-semibold">{p.name}</span>
                        <span className="text-[13px] text-muted-foreground tabular-nums">
                          {count(p.enquiries, "enquiry", "enquiries")} · {count(p.bookings, "booking", "bookings")} · {p.sales} retailed
                        </span>
                      </span>
                      <Conversion value={p.conversion} average={average} />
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
                        <TableHead>Retailed</TableHead>
                        <TableHead className="text-right">Conversion</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {a.people.map((p) => (
                        <TableRow key={p.name}>
                          <TableCell>
                            <span className="flex items-center gap-2.5 font-semibold"><Avatar name={p.name} colour={personColour[p.name]} />{p.name}</span>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{p.enquiries}</TableCell>
                          <TableCell className="text-right tabular-nums">{p.bookings}</TableCell>
                          <TableCell>
                            <span className="flex items-center gap-2.5">
                              <span aria-hidden="true" className="h-2 w-24 rounded-full bg-muted">
                                <span className="block h-2 rounded-full" style={{ width: `${(p.sales / topSales) * 100}%`, background: C.orange }} />
                              </span>
                              <span className="font-semibold tabular-nums">{p.sales}</span>
                            </span>
                          </TableCell>
                          <TableCell className="text-right"><Conversion value={p.conversion} average={average} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </ChartCard>

          <ChartCard
            title="Stock age"
            description="Bikes in the showroom now, by days since they arrived."
            className="lg:col-span-2"
            aside={slow > 0 && (
              <Link to="/stock?tab=showroom" className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-brand-orange-deep hover:underline" style={{ background: tint(C.orange, 14) }}>
                {slow} slow moving
              </Link>
            )}
          >
            {a.age.some((b) => b.value) ? (
              <ColumnChart
                label="Stock age"
                grid={false}
                height={120}
                items={a.age.map((b, i) => ({
                  key: b.label, label: b.label, value: b.value, color: AGE_COLOURS[i], strong: i === a.age.length - 1,
                  title: `${b.label}: ${count(b.value, "bike", "bikes")}`,
                }))}
              />
            ) : <Empty>No bikes in the showroom.</Empty>}
          </ChartCard>
        </div>
      )}
    </section>
  );
}

function Avatar({ name, colour }) {
  return (
    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold text-foreground" style={{ background: tint(colour, 30) }}>
      {initials(name)}
    </span>
  );
}

/**
 * Conversion as a badge: green at or above the dealership's average, amber below it; grey while the average is 0
 * (nobody has converted yet, so there is nothing to compare). Text always says the number.
 */
function Conversion({ value, average }) {
  if (value == null) return <span className="text-muted-foreground">–</span>;
  const bg = !average ? "var(--muted)" : tint(value >= average ? C.aqua : C.amber, 22);
  return (
    <span className="inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums text-foreground" style={{ background: bg }}>
      {value}%
    </span>
  );
}
