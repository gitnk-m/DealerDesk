import * as React from "react";
import { MessageSquareText, CalendarCheck, FileText, Wrench, PackageCheck, RefreshCw, Wallet, ClipboardCheck, Cog, ReceiptText } from "lucide-react";
import { Heading } from "@/components/ui/typography";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useAuth } from "@/app/auth";
import { cn, formatINR } from "@/lib/utils";
import { useAdminDashboard } from "./queries";
import { DashboardSearch } from "./DashboardSearch";
import { DashCard, CARD_ROW } from "./DashCard";
import { ThisMonth } from "./ThisMonth";
import { Analysis } from "./Analysis";

const some = (n, text, none) => (n ? `${n} ${text}` : none);

/** The Admin's dashboard: what waits now, this month, and charts. The database counts it all; no lists are loaded. */
export function AdminDashboard() {
  const [months, setMonths] = React.useState("1");
  const { dealer } = useAuth();
  const { data: d, error, isPending, refetch, isFetching } = useAdminDashboard(Number(months));
  const n = d?.now ?? {};
  const shop = d ? d.shop : dealer?.workshopParts !== false; // Workshop and parts, switched by Master
  const card = (to, icon, label, value, note, alert = false) => <DashCard key={label} to={to} icon={icon} label={label} value={value} note={note} alert={alert} loading={isPending} />;

  const services = card("/services?tab=to_call", Wrench, "Services to call", n.toCall, some(n.servicesOverdue, "overdue", "None overdue"), n.servicesOverdue > 0);
  const groups = [
    {
      title: shop ? "Sales and accounts" : "Sales, accounts and service",
      cards: [
        card("/enquiries?tab=due", MessageSquareText, "Follow-ups due", n.followUps, some(n.followUpsOverdue, "overdue", "None overdue"), n.followUpsOverdue > 0),
        card("/bookings?tab=needs_vehicle", CalendarCheck, "Bookings waiting", n.waiting, some(n.canBlock, "can be blocked now", "Waiting for a bike")),
        card("/bookings?tab=paperwork", FileText, "Paperwork pending", n.paperwork, some(n.insurancePending, "waiting for insurance", "None for insurance")),
        card("/accounts?tab=balance", Wallet, "Balance due", n.balances, n.balances ? `${formatINR(n.balanceDue)} to come in` : "Nothing due"),
        ...(shop ? [] : [services]),
      ],
    },
    ...(shop ? [{
      title: "Service and parts",
      cards: [
        services,
        card("/workshop", ClipboardCheck, "In workshop", n.inWorkshop, some(n.jobsLate, "late", "None late"), n.jobsLate > 0),
        card("/workshop?tab=ready", PackageCheck, "Ready", n.ready, n.ready ? "Waiting for the owner" : "None waiting"),
        card("/parts?tab=low", Cog, "Low stock", n.partsLow, some(n.partsOut, "out of stock", "None out of stock"), n.partsOut > 0),
        card("/parts-sales", ReceiptText, "Parts sales", n.billsToday, n.billsToday ? `${formatINR(n.soldToday)} today` : "Nothing sold today"),
      ],
    }] : []),
  ];

  return (
    <>
      <DashboardSearch />
      {error && (
        <Card className="p-4">
          <EmptyState
            title="Couldn't load the figures"
            description={error.message}
            action={<Button variant="outline" onClick={() => refetch()} loading={isFetching}><RefreshCw aria-hidden="true" />Try again</Button>}
          />
        </Card>
      )}
      {(d || !error) && (
        <>
          {groups.map((g) => (
            <section key={g.title} aria-label={g.title} className="flex flex-col gap-2.5">
              <Heading level={2}>{g.title}</Heading>
              <div className={cn(CARD_ROW, g.cards.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-5")}>{g.cards}</div>
            </section>
          ))}
          <ThisMonth month={d?.thisMonth ?? null} today={d?.today} isAdmin loading={isPending} />
          <Analysis d={d} months={months} onMonths={setMonths} />
        </>
      )}
    </>
  );
}
