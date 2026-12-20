import { Link } from "react-router-dom";
import { format } from "date-fns";
import { History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { KINDS, kindOf } from "./queries";

export const when = (iso) => format(new Date(iso), "dd/MM/yyyy, h:mm a");

/** A short read-only list of log entries, e.g. a dealer's recent activity on Master's dealer page. */
export function ActivityList({ entries, loading, error, limit = 10, moreTo }) {
  if (loading) return <Skeleton className="h-24 w-full" />;
  if (error) return <EmptyState title="Couldn't load the activity" description={error.message} />;
  if (!entries?.length) return <EmptyState icon={History} title="No activity yet" description="Sign-ins, sales, bookings and changes will show here." />;
  const shown = entries.slice(0, limit);
  return (
    <div className="flex flex-col gap-2">
      <ul>
        {shown.map((e) => {
          const kind = KINDS[kindOf(e)];
          return (
            <li key={e.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 border-b py-2.5 last:border-b-0">
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm">{e.summary}</span>
                <span className="text-[13px] text-muted-foreground">{e.actorName} · {when(e.createdAt)}</span>
              </span>
              <Badge variant={kind.tone}>{kind.label}</Badge>
            </li>
          );
        })}
      </ul>
      {moreTo && (
        <Button asChild variant="link" size="sm" className="h-auto self-start px-0">
          <Link to={moreTo}>See all activity</Link>
        </Button>
      )}
    </div>
  );
}
