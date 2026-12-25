import { format, parseISO } from "date-fns";
import { MessageSquareText, CalendarCheck, Bike, Wrench, ClipboardCheck, Cog, ArrowUp, ArrowDown } from "lucide-react";
import { useCan } from "@/app/use-can";
import { cn, formatINR } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

// Each count has its own colour; the same colours as the dashboard charts. The words always say what it is.
const STATS = [
  { key: "enquiries", label: "Enquiries", action: "enquiries", icon: MessageSquareText, colour: "var(--chart-3)" },
  { key: "bookings", label: "Bookings", action: "bookings_view", icon: CalendarCheck, colour: "var(--chart-amber)" },
  { key: "retailed", label: "Bikes retailed", action: "bookings_view", icon: Bike, colour: "var(--chart-2)" },
  { key: "servicesDone", label: "Services done", action: "service_calls", icon: Wrench, colour: "var(--chart-aqua)" },
  { key: "jobsDelivered", label: "Job cards delivered", action: "workshop_view", adminOnly: true, icon: ClipboardCheck, colour: "var(--chart-3)" },
  { key: "partsSold", label: "Parts sold", action: "parts_sales_view", adminOnly: true, money: true, icon: Cog, colour: "var(--chart-2)" },
];

/** This month so far as a navy banner: a count for each area the login works in, with the change since the same days of last month. */
export function ThisMonth({ month, today, isAdmin, loading }) {
  const { can } = useCan();
  const stats = STATS.filter((s) => can(s.action) && (isAdmin || !s.adminOnly));
  const slim = stats.length > 4; // the Admin's six: one row, without icons
  const prev = month ? parseISO(`${month.previousMonth}-01`) : null;
  const prevShort = prev ? format(prev, "MMM") : "";
  return (
    <section
      aria-labelledby="this-month"
      className="relative overflow-hidden rounded-xl bg-[linear-gradient(120deg,#0f2a4a_0%,#16365c_55%,#1f4a7a_100%)] px-5 py-5 text-white sm:px-6 dark:border dark:border-border"
    >
      <span aria-hidden="true" className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-[radial-gradient(circle,rgba(232,97,26,.35),rgba(232,97,26,0)_70%)]" />
      <div className="relative mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="this-month" className="font-display text-lg font-bold">This month</h2>
        {month && (
          <span className="text-[13px] text-[#b9c7da]">
            {format(parseISO(today), "MMMM yyyy")} · compared with 1–{Number(month.previousTo.slice(8))} {format(prev, "MMMM")}
          </span>
        )}
      </div>
      <ul className={cn("relative grid grid-cols-2 gap-2.5 lg:gap-3 max-lg:[&>*:last-child:nth-child(odd)]:col-span-2", slim ? "sm:grid-cols-3 xl:grid-cols-6" : "lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none")}>
        {stats.map(({ key, label, money, icon: Icon, colour }) => {
          const now = month?.current[key] ?? 0;
          const diff = now - (month?.previous[key] ?? 0);
          return (
            <li key={key} className={cn("flex min-w-0 items-center gap-2.5 rounded-lg border border-white/12 bg-white/8 sm:gap-3 sm:px-3.5", slim ? "px-3 py-2.5" : "px-2.5 py-3")}>
              {!slim && (
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg sm:size-9" style={{ background: colour }}>
                  <Icon className="size-4 text-white sm:size-5" />
                </span>
              )}
              <span className="flex min-w-0 flex-col">
                {loading ? (
                  <Skeleton className="h-6 w-10 bg-white/15" />
                ) : (
                  <span className={cn("font-display leading-6 font-bold tabular-nums", slim ? "text-xl" : "text-2xl")}>{money ? formatINR(now) : now}</span>
                )}
                <span className="mt-0.5 text-xs leading-4 text-[#c9d3e0]">{label}</span>
                {!loading && month && (
                  <span className={`mt-0.5 flex items-center gap-0.5 text-[11px] font-semibold ${diff > 0 ? "text-[#5ee0b8]" : diff < 0 ? "text-[#ffb48a]" : "text-[#c9d3e0]"}`}>
                    {diff > 0 && <ArrowUp aria-hidden="true" className="size-3" />}
                    {diff < 0 && <ArrowDown aria-hidden="true" className="size-3" />}
                    {diff === 0 ? `Same as ${prevShort}` : <><span className="sr-only">{diff > 0 ? "Up" : "Down"}</span>{money ? formatINR(Math.abs(diff)) : Math.abs(diff)} vs {prevShort}</>}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
