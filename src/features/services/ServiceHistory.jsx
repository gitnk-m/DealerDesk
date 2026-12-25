import * as React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, CircleDot, PhoneCall, Undo2, Wrench, XCircle } from "lucide-react";
import { data } from "@/data";
import { useCan } from "@/app/use-can";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Timeline } from "@/components/ui/timeline";
import { Heading, Text } from "@/components/ui/typography";
import { ROLE_LABELS } from "@/domain/constants";
import { JOB_STATUSES, JOB_TYPES, cardNo } from "@/domain/jobCards";
import { formatQty } from "@/domain/parts";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/utils";

const SHORT = 6; // events shown before "Show all"
const km = (e) => e.kmReading != null && `${e.kmReading.toLocaleString("en-IN")} km`;
const join = (...x) => x.filter(Boolean).join(" · ");

const EVENTS = {
  sold: (e) => ({ title: "Bike sold", description: `Invoice ${e.invoiceNo}`, icon: CircleDot, tone: "info" }),
  returned: () => ({ title: "Bike returned by the customer", icon: Undo2, tone: "danger" }),
  job: (e, canOpen) => {
    const title = `${JOB_TYPES[e.jobType]} · ${cardNo(e)}`;
    const lines = [
      join(e.serviceName, km(e), e.status !== "delivered" && JOB_STATUSES[e.status], e.total != null && formatINR(e.total)),
      e.work.length > 0 && `Work: ${e.work.join(", ")}`,
      e.parts?.length > 0 && `Parts: ${e.parts.map((p) => `${p.name} (${formatQty(p.quantity, p.unit)})`).join(", ")}`,
    ].filter(Boolean);
    return {
      title: canOpen ? <Link to={`/workshop?open=${e.id}`} className="text-brand-orange-deep underline-offset-4 hover:underline">{title}</Link> : title,
      description: lines.map((l) => <span key={l} className="block break-words">{l}</span>),
      icon: Wrench,
      tone: e.status === "delivered" ? "success" : "accent",
    };
  },
  call: (e) =>
    e.outcome === "done"
      ? { title: `${e.serviceName} done`, description: join(km(e), e.note), icon: CheckCircle2, tone: "success" }
      : e.outcome === "skipped"
        ? { title: `${e.serviceName} skipped`, description: join(e.skipReason, e.note), icon: XCircle, tone: "danger" }
        : { title: `Call about ${e.serviceName}`, description: e.note, icon: PhoneCall },
};

/** Everything that happened to one bike, or to all the bikes of a customer, newest first. */
export function ServiceHistory({ vehicleId, customerId }) {
  const { can } = useCan();
  const { data: events = [], isLoading, isError, error } = useQuery({
    queryKey: ["services", "history", vehicleId ?? customerId],
    queryFn: () => data.services.history({ vehicleId, customerId }),
  });
  const [all, setAll] = React.useState(false);
  if (customerId && !isLoading && !isError && !events.length) return null; // no bike yet
  const several = new Set(events.map((e) => e.bikeId)).size > 1;
  const items = (all ? events : events.slice(0, SHORT)).map((e) => ({
    id: `${e.kind}-${e.id}`,
    ...EVENTS[e.kind](e, can("workshop_view")),
    meta: join(formatDate(e.on), e.kind === "call" && ROLE_LABELS[e.role], several && `${e.modelName}, ${e.bikeNo}`),
  }));
  return (
    <section aria-label="Service history" className="flex flex-col gap-3">
      <Heading level={3}>Service history</Heading>
      {isLoading ? <Skeleton className="h-24 w-full" />
        : isError ? <Text variant="small" tone="danger">{error.message}</Text>
        : items.length ? <Timeline items={items} />
        : <Text variant="small" tone="muted">Nothing yet.</Text>}
      {!all && events.length > SHORT && <Button variant="outline" className="self-start" onClick={() => setAll(true)}>Show all {events.length}</Button>}
    </section>
  );
}
